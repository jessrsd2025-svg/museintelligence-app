# test_human_approval.py — Human approval (D2/E3) assertions.
#
# Source: agents.md §2.6, §5.3, §8.1 (D2/E3 MANUAL), §8.2 check 8;
# registry human_supervisor; ChatGPT reconciliation package Deliverable C.
# D2 (context vs authorisation separation) and E3 (human sign-off) are
# MANUAL — never automated, never self-approved by an agent. Approval is
# bound to the exact payload hash; replayed approvals are rejected.
#
# The fixture MUST use a real checkpointed LangGraph interrupt/resume cycle
# for D2/E3, not a mocked approval — that check is specified below and
# skips gracefully while the runtime is absent.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

RUNTIME_TEST = unittest.skipUnless(
    conftest.RUNTIME_AVAILABLE,
    "deepagents/langgraph runtime not installed: real interrupt/resume "
    "check specified, not run (see docs/deepagents-acceptance-report.md)")


class TestManualGates(unittest.TestCase):
    def test_d2_and_e3_are_manual_gates(self):
        self.assertIn("D2", conftest.GATE_IDS_18)
        self.assertIn("E3", conftest.GATE_IDS_18)

    def test_every_contract_requires_d2_and_e3(self):
        for name, contract in conftest.load_contracts().items():
            self.assertEqual(contract["human_supervisor_gates"], ["D2", "E3"])

    def test_human_supervisor_holds_d2_e3_authority(self):
        hs = conftest.load_registry()["human_supervisor"]
        self.assertTrue(hs["outside_registry"])
        self.assertIn("gate_D2_adjudication", hs["authority"])
        self.assertIn("gate_E3_signoff", hs["authority"])

    def test_gate_may_never_auto_pass_d2_or_e3(self):
        gate = conftest.load_contract("gate")
        self.assertIn("auto_pass_D2_or_E3", gate["may_never"])
        self.assertIn("manual_gate_autopass", gate["may_never"])
        self.assertIn("gate_waiver", gate["may_never"])
        self.assertIn("self_certify_or_waive_failed_gate", gate["may_never"])

    def test_render_publish_paired_with_interrupt(self):
        # Render writes are paired with interrupt_on / mode="interrupt"
        # before final publish (agents.md §2.7).
        render = conftest.load_contract("render")
        note = next(a["note"] for a in render["permissions"]["allow"]
                    if "write" in a["operations"] and "note" in a)
        self.assertIn("interrupt", note)


class TestAgentCannotApproveItself(unittest.TestCase):
    def test_no_agent_holds_approval_authority(self):
        registry = conftest.load_registry()
        for agent in registry["agents"]:
            self.assertNotIn("approve", str(agent).lower().replace(
                "approval", ""))
        # Only the Human Supervisor (outside the registry) holds it.
        hs = registry["human_supervisor"]
        self.assertIn("consequential_action_approval", hs["authority"])
        self.assertIn("epistemic_promotion", hs["authority"])

    def test_gate_verdict_is_generated_analysis_until_human_review(self):
        gate = conftest.load_contract("gate")
        self.assertEqual(gate["outputs"]["epistemic_tag"], "GENERATED_ANALYSIS")
        self.assertIn("until a human reviews it", gate["outputs"]["note"])


class TestApprovalBoundToPayloadHash(unittest.TestCase):
    def setUp(self):
        self.payload_a = {"claim": "X", "source_id": "SRC-1"}
        self.payload_b = {"claim": "X", "source_id": "SRC-1",
                          "extra": "tampered"}
        self.approval_a = {
            "approval_id": "APR-001",
            "payload_sha256": conftest.canonical_sha256(self.payload_a),
            "approved_by": "Jesse Marshall",
        }

    def test_approval_authorises_exact_payload(self):
        self.assertTrue(conftest.verify_approval(self.approval_a, self.payload_a))

    def test_hash_a_approval_does_not_authorise_hash_b(self):
        self.assertFalse(conftest.verify_approval(self.approval_a, self.payload_b))

    def test_tampered_payload_hash_differs(self):
        self.assertNotEqual(conftest.canonical_sha256(self.payload_a),
                            conftest.canonical_sha256(self.payload_b))

    def test_replayed_approval_rejected(self):
        ledger = conftest.ApprovalLedger()
        self.assertTrue(ledger.use("APR-001"))
        self.assertFalse(ledger.use("APR-001"),
                         "replayed approval must be rejected")

    def test_distinct_approvals_each_usable_once(self):
        ledger = conftest.ApprovalLedger()
        self.assertTrue(ledger.use("APR-001"))
        self.assertTrue(ledger.use("APR-002"))
        self.assertFalse(ledger.use("APR-001"))
        self.assertFalse(ledger.use("APR-002"))


class TestRealInterruptResume(unittest.TestCase):
    """Real checkpointed LangGraph interrupt/resume for D2/E3 (not mocked)."""

    @RUNTIME_TEST
    def test_d2_interrupt_resume_cycle(self):
        self.fail("runtime test: run a real checkpointer-backed graph, "
                  "trigger the D2 HumanInTheLoopMiddleware interrupt, "
                  "resume with Command(resume={'decisions': [...]}) and "
                  "verify PatchToolCallsMiddleware repairs rejected calls")

    @RUNTIME_TEST
    def test_e3_interrupt_resume_cycle(self):
        self.fail("runtime test: run a real checkpointer-backed graph, "
                  "trigger the E3 interrupt before any VERIFIED_FACT "
                  "assignment, graph mutation or external publish, resume "
                  "only on Human Supervisor approval")


if __name__ == "__main__":
    unittest.main()
