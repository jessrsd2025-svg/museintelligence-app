import unittest

from museintelligence.gsa_gate import (
    GSAWorkflow, GSAWorkflowError, REVIEW_PHRASE, payload_hash,
)


class MockGateway:
    def __init__(self):
        self.calls = []

    def request(self, method, path, body=None):
        self.calls.append((method, path, body))
        return {"accepted": True, "path": path}


def valid_fields():
    return {
        "source_id": "SRC-GSA-001",
        "source_locator": "https://example.gov/record/1",
        "retrieved_at": "2026-12-13T09:00:00Z",
        "originator": "GSA public record",
        "domain_tags": ["procurement"],
        "target_entities": ["UEI-123"],
        "evidence_excerpt": "Published source excerpt.",
        "confidence": 0.85,
        "classification": "SOURCE_REPORTED",
        "subject": "UEI-123",
        "predicate_candidate": "REFERENCES",
        "object": "SOL-456",
        "claim_text": "The public record references solicitation SOL-456.",
    }


class GSAGateTests(unittest.TestCase):
    def setUp(self):
        self.gateway = MockGateway()
        self.flow = GSAWorkflow(self.gateway, secret="test-secret",
                                principal="human-supervisor", approver_token="supervisor-token", clock=lambda: 1000.0)

    def test_missing_provenance_rejected(self):
        fields = valid_fields()
        del fields["originator"]
        with self.assertRaisesRegex(GSAWorkflowError, "INCOMPLETE_PROVENANCE"):
            self.flow.propose(fields)

    def test_changed_after_review_payload_rejected(self):
        proposal = self.flow.propose(valid_fields())
        changed = dict(proposal["payload"])
        changed["provenance"] = dict(changed["provenance"], evidence_excerpt="tampered")
        with self.assertRaisesRegex(GSAWorkflowError, "payload hash changed"):
            self.flow.approve(changed, proposal["payload_hash"], REVIEW_PHRASE, "supervisor-token")

    def test_pc001_rejected(self):
        fields = valid_fields()
        fields["predicate_candidate"] = "OWNS"
        with self.assertRaisesRegex(GSAWorkflowError, "PC-001 FAIL-CLOSED"):
            self.flow.propose(fields)

    def test_unapproved_write_rejected(self):
        proposal = self.flow.propose(valid_fields())
        with self.assertRaisesRegex(GSAWorkflowError, "Unapproved write"):
            self.flow.write(proposal["payload"], proposal["payload_hash"])
        self.assertEqual(self.gateway.calls, [])

    def test_e3_approved_exact_payload_accepted_with_mock_transport(self):
        proposal = self.flow.propose(valid_fields())
        approval = self.flow.approve(proposal["payload"], proposal["payload_hash"], REVIEW_PHRASE, "supervisor-token")
        self.assertTrue(approval["graph_mutation_authorized"])
        result = self.flow.write(proposal["payload"], proposal["payload_hash"])
        self.assertTrue(result["graph_mutation_authorized"])
        self.assertEqual(result["gateway_result"]["accepted"], True)
        self.assertEqual(self.gateway.calls[0][1], "/gsa/write")
        self.assertTrue(self.gateway.calls[0][2]["governance"]["graph_mutation_authorized"])

    def test_read_path_allowed_without_e3(self):
        result = self.flow.read({"label": "Post", "limit": 10})
        self.assertEqual(result["accepted"], True)
        self.assertEqual(self.gateway.calls[0][1], "/gsa/read")


if __name__ == "__main__":
    unittest.main()
