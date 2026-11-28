# test_provenance.py — Provenance triad and lineage assertions.
#
# Source: agents.md §6.1–§6.4, §6.7; museintelligence/provenance.py
# (RFC 8785 + SHA-256); governance/policy_conflict_register.md PC-005
# (source provenance vs generated-artifact lineage must not be conflated).

import hashlib
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

FULL_TRIAD = {
    "source_id": "SRC-TEST-001",
    "source_locator": "https://example.invalid/doc.md",
    "retrieval_timestamp": "2026-11-28T15:00:00Z",
}


class TestProvenanceTriadRequired(unittest.TestCase):
    def test_ingest_outputs_carry_triad(self):
        fields = conftest.load_contract("ingest")["outputs"]["fields"]
        for f in conftest.PROVENANCE_TRIAD:
            self.assertIn(f, fields)

    def test_research_findings_carry_triad(self):
        fields = conftest.load_contract("research")["outputs"]["finding_fields"]
        for f in conftest.PROVENANCE_TRIAD:
            self.assertIn(f, fields)

    def test_provenance_middleware_requires_triad(self):
        registry = conftest.load_registry()
        prov = next(m for m in registry["middleware"]
                    if m["name"] == "ProvenanceMiddleware")
        self.assertEqual(prov["requires"], conftest.PROVENANCE_TRIAD)


class TestIncompleteProvenanceFails(unittest.TestCase):
    def test_each_missing_triad_field_fails(self):
        # Parametrize missing source_id / source_locator /
        # retrieval_timestamp → FAIL with INCOMPLETE_PROVENANCE and
        # quarantine_required true (package Deliverable C).
        for missing in conftest.PROVENANCE_TRIAD:
            report = dict(FULL_TRIAD)
            del report[missing]
            self.assertEqual(conftest.check_provenance_triad(report), [missing])
            self.assertTrue(bool(conftest.check_provenance_triad(report)))

    def test_empty_report_missing_all_three(self):
        self.assertEqual(conftest.check_provenance_triad({}),
                         conftest.PROVENANCE_TRIAD)

    def test_complete_triad_passes(self):
        self.assertEqual(conftest.check_provenance_triad(FULL_TRIAD), [])

    def test_empty_string_field_counts_as_missing(self):
        report = dict(FULL_TRIAD, source_locator="")
        self.assertIn("source_locator", conftest.check_provenance_triad(report))


class TestCanonicalisation(unittest.TestCase):
    def test_canonical_hash_stable_across_key_order(self):
        a = {"b": 2, "a": {"d": 4, "c": 3}}
        b = {"a": {"c": 3, "d": 4}, "b": 2}
        self.assertEqual(conftest.canonical_sha256(a),
                         conftest.canonical_sha256(b))

    def test_canonical_hash_is_sha256_hex(self):
        digest = conftest.canonical_sha256({"x": 1})
        self.assertEqual(len(digest), 64)
        self.assertEqual(digest, hashlib.sha256(
            json.dumps({"x": 1}, sort_keys=True,
                       separators=(",", ":"), ensure_ascii=False
                       ).encode("utf-8")).hexdigest())

    def test_different_payload_different_hash(self):
        self.assertNotEqual(conftest.canonical_sha256({"x": 1}),
                            conftest.canonical_sha256({"x": 2}))


class TestGeneratedArtifactLineage(unittest.TestCase):
    """PC-005: generated artifacts carry lineage, not source provenance."""

    def test_render_outputs_carry_lineage_not_source_triad(self):
        render = conftest.load_contract("render")
        fields = render["outputs"]["fields"]
        self.assertIn("output_sha256", fields)
        self.assertIn("source_ids_cited", fields)
        self.assertIn("quarantined_omitted", fields)
        # A rendered artifact cites its parent sources; it does not claim
        # to BE a source object (no source_locator of its own).
        self.assertNotIn("source_locator", fields)

    def test_graph_outputs_carry_svg_hash(self):
        graph = conftest.load_contract("graph")
        self.assertIn("svg_sha256", graph["outputs"]["fields"])
        self.assertIn("deterministic_svg", graph["outputs"]["fields"])

    def test_no_contract_manufactures_source_attribution(self):
        # No contract may assign VERIFIED_FACT or claim a generated report
        # is a primary source. Ingest's SOURCE_REPORTED tag applies to the
        # extracted claims, and its own report stays GENERATED_ANALYSIS
        # until gated (contract note).
        ingest = conftest.load_contract("ingest")
        self.assertIn("assign_VERIFIED_FACT", ingest["may_never"])
        self.assertIn("GENERATED_ANALYSIS", ingest["outputs"]["note"])

    def test_market_envelopes_are_lineage_not_evidence(self):
        research = conftest.load_contract("research")
        rules = research["outputs"]["sentiment_envelope_rules"]
        self.assertEqual(rules["epistemic_tag"], "SENTIMENT_ONLY")
        self.assertEqual(rules["confidence_weight"], 0.0)
        self.assertFalse(rules["graph_mutation_authorized"])
        self.assertTrue(rules["human_review_required"])


class TestEpistemicTags(unittest.TestCase):
    def test_gate_verdict_is_generated_analysis(self):
        gate = conftest.load_contract("gate")
        self.assertEqual(gate["outputs"]["epistemic_tag"], "GENERATED_ANALYSIS")

    def test_registry_default_epistemic_tag(self):
        self.assertEqual(conftest.load_registry()["defaults"]["epistemic_tag"],
                         "GENERATED_ANALYSIS")

    def test_no_agent_may_assign_verified_fact(self):
        for name in ("ingest", "research"):
            contract = conftest.load_contract(name)
            self.assertIn("assign_VERIFIED_FACT", contract["may_never"])
        render = conftest.load_contract("render")
        self.assertIn("VERIFIED_FACT_assignment", render["may_never"])


if __name__ == "__main__":
    unittest.main()
