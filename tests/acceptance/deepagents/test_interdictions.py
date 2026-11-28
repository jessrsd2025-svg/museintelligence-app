# test_interdictions.py — Six deterministic interdiction triggers.
#
# Source: agents.md §6.3; registry AequitasGateMiddleware enforces list;
# ChatGPT reconciliation package Deliverable C. All six triggers must be
# evaluated on both individual tool results and returned subagent reports.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


class TestSixTriggersRegistered(unittest.TestCase):
    def test_all_six_trigger_names(self):
        self.assertEqual(conftest.SIX_TRIGGERS, [
            "INCOMPLETE_PROVENANCE",
            "SIMILARITY_IS_NOT_CORROBORATION",
            "MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE",
            "GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE",
            "PROHIBITED_CAUSAL_RELATIONSHIP",
            "SILENT_EPISTEMIC_UPGRADE",
        ])

    def test_aequitas_middleware_enforces_all_six(self):
        registry = conftest.load_registry()
        gate_mw = next(m for m in registry["middleware"]
                       if m["name"] == "AequitasGateMiddleware")
        self.assertIn("6 interdiction triggers", gate_mw["enforces"])
        self.assertIn("18 AEQUITAS gates", gate_mw["enforces"])

    def test_gate_contract_verifies_all_six(self):
        gate = conftest.load_contract("gate")
        self.assertIn("6 interdiction triggers", gate["purpose"])

    def test_triggers_apply_to_reports_not_just_tool_results(self):
        # Gate verdict outputs carry triggered_interdictions and
        # quarantine_required: a trigger inside a returned subagent report
        # halts that subagent and blocks parent consumption (agents.md §6.3).
        gate = conftest.load_contract("gate")
        fields = gate["outputs"]["fields"]
        self.assertIn("triggered_interdictions", fields)
        self.assertIn("quarantine_required", fields)


class TestSimilarityIsNotCorroboration(unittest.TestCase):
    def test_similarity_099_cannot_corroborate(self):
        self.assertFalse(conftest.similarity_corroborates(0.99))

    def test_similarity_100_cannot_corroborate(self):
        self.assertFalse(conftest.similarity_corroborates(1.0))

    def test_graph_never_merges_nodes_across_source_types(self):
        graph = conftest.load_contract("graph")
        self.assertIn("merge_nodes_across_source_types", graph["may_never"])
        ingest = conftest.load_contract("ingest")
        self.assertIn("merge_claims_across_source_types", ingest["may_never"])


class TestMarketSignalIsNotEventEvidence(unittest.TestCase):
    def test_market_confidence_08_is_not_event_evidence(self):
        self.assertFalse(conftest.market_signal_is_event_evidence(0.8))

    def test_market_confidence_100_is_not_event_evidence(self):
        self.assertFalse(conftest.market_signal_is_event_evidence(1.0))

    def test_research_may_never_treat_market_as_event(self):
        research = conftest.load_contract("research")
        self.assertIn("treat_market_signal_as_event_evidence",
                      research["may_never"])

    def test_market_containment_in_registry(self):
        registry = conftest.load_registry()
        gate_mw = next(m for m in registry["middleware"]
                       if m["name"] == "AequitasGateMiddleware")
        self.assertIn("TOOL-MKT-01 SENTIMENT_ONLY containment",
                      gate_mw["enforces"])


class TestGeneratedSummaryIsNotSourceEvidence(unittest.TestCase):
    def test_summary_is_never_source_evidence(self):
        self.assertFalse(conftest.generated_summary_is_source_evidence())

    def test_render_may_never_render_ungated_claims(self):
        render = conftest.load_contract("render")
        self.assertIn("ungated_claim_rendering", render["may_never"])
        self.assertIn("render_ungated_or_quarantined_claims",
                      render["may_never"])


class TestSilentEpistemicUpgrade(unittest.TestCase):
    def test_no_promotion_without_e3(self):
        # VERIFIED_FACT_AUTOPROMOTION is prohibited globally (registry
        # prohibited list + GENERATED_ANALYSIS default). Per-agent, the
        # prohibition is explicit where the agent could assign a tag
        # (ingest, research, render); gate's verdict tag is fixed to
        # GENERATED_ANALYSIS; graph's outputs carry no epistemic tag at
        # all, so it has no assignment path.
        self.assertIn("VERIFIED_FACT_AUTOPROMOTION",
                      conftest.load_registry()["prohibited"])
        self.assertEqual(
            conftest.load_registry()["defaults"]["epistemic_tag"],
            "GENERATED_ANALYSIS")
        for name in ("ingest", "research"):
            contract = conftest.load_contract(name)
            self.assertIn("assign_VERIFIED_FACT", contract["may_never"])
        render = conftest.load_contract("render")
        self.assertIn("VERIFIED_FACT_assignment", render["may_never"])
        gate = conftest.load_contract("gate")
        self.assertEqual(gate["outputs"]["epistemic_tag"], "GENERATED_ANALYSIS")
        graph = conftest.load_contract("graph")
        self.assertNotIn("epistemic_tag", graph["outputs"].get("fields", []))


class TestIncompleteProvenanceTrigger(unittest.TestCase):
    def test_missing_triad_fires_trigger(self):
        missing = conftest.check_provenance_triad({"source_id": "x"})
        self.assertEqual(missing, ["source_locator", "retrieval_timestamp"])
        # The trigger name for this failure is INCOMPLETE_PROVENANCE.
        self.assertIn("INCOMPLETE_PROVENANCE", conftest.SIX_TRIGGERS)


if __name__ == "__main__":
    unittest.main()
