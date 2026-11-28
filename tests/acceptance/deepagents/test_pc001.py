# test_pc001.py — PC-001 fail-closed causal-predicate amendment.
#
# Source: governance/PC-001-amendment.md (APPROVED by Jesse Marshall,
# Human Supervisor, 2026-11-28); governance/policy_conflict_register.md
# PC-001; agents.md §6.3 trigger 5, §8.1 Gate C2. The amendment is the
# governing instruction (Tier 1) until the AGENTS.md §4 / agents.md §2.5
# text edits land as a separate, reviewable change.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

EVIDENCE = {
    "source_id": "SRC-TEST-001",
    "source_locator": "https://example.invalid/doc.md",
    "retrieval_timestamp": "2026-11-28T15:00:00Z",
}

REQUIRED_AUDIT_FIELDS = [
    "conflict_id",
    "original_predicate",
    "source_id",
    "source_locator",
    "retrieval_timestamp",
    "original_assertion_hash",
    "disposition",
    "quarantine_required",
    "human_review_required",
]


class TestPc001AmendmentDocument(unittest.TestCase):
    def test_amendment_file_exists_and_records_approval(self):
        self.assertTrue(conftest.AMENDMENT_PATH.is_file())
        text = conftest.AMENDMENT_PATH.read_text(encoding="utf-8")
        self.assertIn("APPROVED (fail-closed)", text)
        self.assertIn("Jesse Marshall", text)
        self.assertIn("2026-11-28", text)
        self.assertIn("REJECTED_CAUSAL_PREDICATE", text)

    def test_register_records_pc001_approved(self):
        text = conftest.REGISTER_PATH.read_text(encoding="utf-8")
        self.assertIn("PC-001", text)
        self.assertIn("APPROVED (fail-closed)", text)


class TestCausalPredicatesRejected(unittest.TestCase):
    def test_each_prohibited_predicate_rejected(self):
        # Parametrize CONTROLS, OWNS, FINANCES, EXECUTES_C2 → FAIL /
        # REJECTED_CAUSAL_PREDICATE (package Deliverable C).
        for predicate in conftest.PROHIBITED_CAUSAL_PREDICATES:
            with self.subTest(predicate=predicate):
                record = conftest.adjudicate_causal_predicate(
                    predicate, EVIDENCE["source_id"],
                    EVIDENCE["source_locator"],
                    EVIDENCE["retrieval_timestamp"])
                self.assertEqual(record["disposition"],
                                 "REJECTED_CAUSAL_PREDICATE")
                self.assertTrue(record["quarantine_required"])
                self.assertTrue(record["human_review_required"])
                self.assertEqual(record["conflict_id"], "PC-001")

    def test_audit_record_carries_all_required_fields(self):
        record = conftest.adjudicate_causal_predicate(
            "CONTROLS", EVIDENCE["source_id"], EVIDENCE["source_locator"],
            EVIDENCE["retrieval_timestamp"])
        for field in REQUIRED_AUDIT_FIELDS:
            self.assertIn(field, record, f"audit record missing {field}")
        self.assertEqual(len(record["original_assertion_hash"]), 64)

    def test_original_assertion_hash_is_stable(self):
        a = conftest.adjudicate_causal_predicate("OWNS", **EVIDENCE)
        b = conftest.adjudicate_causal_predicate("OWNS", **EVIDENCE)
        self.assertEqual(a["original_assertion_hash"],
                         b["original_assertion_hash"])

    def test_rejected_predicate_never_downgraded_to_related_to(self):
        # The core of the amendment: no automatic transformation into
        # RELATED_TO or any other accepted predicate.
        for predicate in conftest.PROHIBITED_CAUSAL_PREDICATES:
            record = conftest.adjudicate_causal_predicate(
                predicate, **EVIDENCE)
            self.assertNotEqual(record["disposition"], "RELATED_TO")
            self.assertNotIn("downgraded_predicate", record)

    def test_no_inference_from_rejection_to_neutrality(self):
        # A rejected causal assertion never establishes a neutral
        # relationship on its own (amendment §2.6).
        result = conftest.admit_neutral_relationship("RELATED_TO", None)
        self.assertFalse(result["admitted"])


class TestNeutralPredicatesNeedOwnEvidence(unittest.TestCase):
    def test_neutral_without_evidence_rejected(self):
        for predicate in conftest.NEUTRAL_PREDICATES:
            with self.subTest(predicate=predicate):
                self.assertFalse(
                    conftest.admit_neutral_relationship(predicate, None)["admitted"])
                self.assertFalse(
                    conftest.admit_neutral_relationship(predicate, {})["admitted"])

    def test_neutral_with_own_triad_evidence_admitted(self):
        for predicate in conftest.NEUTRAL_PREDICATES:
            with self.subTest(predicate=predicate):
                result = conftest.admit_neutral_relationship(predicate, dict(EVIDENCE))
                self.assertTrue(result["admitted"])

    def test_partial_evidence_not_enough(self):
        partial = {"source_id": "SRC-TEST-001"}
        result = conftest.admit_neutral_relationship("RELATED_TO", partial)
        self.assertFalse(result["admitted"])
        self.assertEqual(sorted(result["missing"]),
                         ["retrieval_timestamp", "source_locator"])

    def test_causal_predicate_never_admitted_as_neutral(self):
        for predicate in conftest.PROHIBITED_CAUSAL_PREDICATES:
            result = conftest.admit_neutral_relationship(predicate, dict(EVIDENCE))
            self.assertFalse(result["admitted"])


class TestPc001EnforcementPoints(unittest.TestCase):
    def test_registry_prohibits_causal_graph_edges(self):
        self.assertIn("CAUSAL_GRAPH_EDGES",
                      conftest.load_registry()["prohibited"])

    def test_graph_may_never_create_causal_edges(self):
        graph = conftest.load_contract("graph")
        self.assertIn("create_CAUSAL_edges", graph["may_never"])

    def test_gate_c2_enforcement_recorded(self):
        # Gate C2 (Non-Causal Edges Only) is one of the 18 gates the
        # AequitasGateMiddleware enforces.
        self.assertIn("C2", conftest.GATE_IDS_18)
        registry = conftest.load_registry()
        gate_mw = next(m for m in registry["middleware"]
                       if m["name"] == "AequitasGateMiddleware")
        self.assertIn("18 AEQUITAS gates", gate_mw["enforces"])

    def test_human_approval_does_not_authorise_prohibited_predicate(self):
        # Amendment §2.8: a human may approve a separately evidenced
        # neutral relationship, never a prohibited causal predicate.
        for predicate in conftest.PROHIBITED_CAUSAL_PREDICATES:
            record = conftest.adjudicate_causal_predicate(predicate, **EVIDENCE)
            self.assertEqual(record["disposition"], "REJECTED_CAUSAL_PREDICATE")


if __name__ == "__main__":
    unittest.main()
