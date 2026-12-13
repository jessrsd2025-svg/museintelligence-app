from __future__ import annotations

import unittest

from museintelligence.gsa_intake import GSAIntakeError, build_gsa_proposal


VALID = {
    "source_id": "SRC-GSA-TEST-001",
    "source_locator": "https://example.gov/record/001",
    "retrieved_at": "2026-12-13T09:00:00Z",
    "record_type": "AWARD_OBSERVATION",
    "subject": "Award-001",
    "predicate_candidate": "REFERENCES",
    "object": "Solicitation-001",
    "claim_text": "The source record references Solicitation-001.",
    "notes": "Synthetic test fixture only.",
}


class GSAIntakeTests(unittest.TestCase):
    def test_valid_submission_is_ephemeral_proposal(self):
        proposal = build_gsa_proposal(VALID)
        self.assertEqual(proposal["epistemic_status"], "SOURCE_REPORTED")
        self.assertEqual(proposal["review_status"], "PENDING_HUMAN_REVIEW")
        self.assertFalse(proposal["governance"]["graph_mutation_authorized"])
        self.assertEqual(proposal["governance"]["persistence"], "NONE")
        self.assertTrue(proposal["governance"]["human_review_required"])

    def test_missing_provenance_fails_closed(self):
        fields = dict(VALID)
        fields["source_locator"] = ""
        with self.assertRaisesRegex(GSAIntakeError, "INCOMPLETE_PROVENANCE"):
            build_gsa_proposal(fields)

    def test_naive_timestamp_is_rejected(self):
        fields = dict(VALID)
        fields["retrieved_at"] = "2026-12-13T09:00:00"
        with self.assertRaisesRegex(GSAIntakeError, "timezone"):
            build_gsa_proposal(fields)

    def test_pc001_predicates_are_rejected_not_downgraded(self):
        for predicate in ("CONTROLS", "OWNS", "FINANCES", "EXECUTES_C2"):
            fields = dict(VALID)
            fields["predicate_candidate"] = predicate
            with self.subTest(predicate=predicate):
                with self.assertRaisesRegex(GSAIntakeError, "PC-001 FAIL-CLOSED"):
                    build_gsa_proposal(fields)

    def test_causal_predicate_is_rejected(self):
        fields = dict(VALID)
        fields["predicate_candidate"] = "CAUSES"
        with self.assertRaisesRegex(GSAIntakeError, "causal predicate"):
            build_gsa_proposal(fields)


if __name__ == "__main__":
    unittest.main()
