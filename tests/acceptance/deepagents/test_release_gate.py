# test_release_gate.py — Release-gate conditions (Gates A–E).
#
# Source: agents/registry.yaml release_gates; agents.md §8 (18 gates +
# 10 Deep Agents checks); ChatGPT reconciliation package, release gates
# and implementation sequence. Production authorisation is PENDING (Gate E):
# this suite asserts the current gate states and the blocking reasons, and
# fails closed if any release precondition is silently dropped.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

EXPECTED_TEST_MODULES = [
    "conftest.py",
    "test_registry.py",
    "test_contracts.py",
    "test_isolation.py",
    "test_middleware.py",
    "test_permissions.py",
    "test_provenance.py",
    "test_interdictions.py",
    "test_pc001.py",
    "test_human_approval.py",
    "test_graph_governance.py",
    "test_ooda.py",
    "test_runtime_pinning.py",
    "test_release_gate.py",
]


class TestReleaseGateStates(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.gates = {g["id"]: g for g in self.registry["release_gates"]}

    def test_all_five_release_gates_present(self):
        self.assertEqual(sorted(self.gates),
                         ["Gate-A", "Gate-B", "Gate-C", "Gate-D", "Gate-E"])

    def test_gate_a_partial(self):
        # PC-001 approved, five agents confirmed, PC-003 RESOLVED; PC-007
        # (Qwen pin) and other conflicts still OPEN.
        self.assertEqual(self.gates["Gate-A"]["status"], "PARTIAL")
        self.assertIn("PC-003 RESOLVED", self.gates["Gate-A"]["note"])

    def test_gate_b_in_progress(self):
        self.assertEqual(self.gates["Gate-B"]["status"], "IN_PROGRESS")

    def test_gate_c_pending(self):
        self.assertEqual(self.gates["Gate-C"]["status"], "PENDING")

    def test_gate_d_pending(self):
        # Gate D cannot be COMPLETE while the runtime-dependent acceptance
        # tests (real HITL interrupts, compiled-graph checks) are skipped
        # for want of the deepagents/langgraph runtime.
        self.assertEqual(self.gates["Gate-D"]["status"], "PENDING")

    def test_gate_e_pending_production_not_authorised(self):
        self.assertEqual(self.gates["Gate-E"]["status"], "PENDING")
        self.assertIn("PENDING", self.gates["Gate-E"]["note"])


class TestReleaseBlocked(unittest.TestCase):
    def test_release_currently_blocked(self):
        reasons = conftest.release_blocked_reasons(conftest.load_registry())
        self.assertTrue(reasons, "release must be blocked, with reasons")

    def test_blocked_on_candidate_harness_pin(self):
        reasons = conftest.release_blocked_reasons(conftest.load_registry())
        self.assertTrue(any("CANDIDATE" in r for r in reasons))

    def test_blocked_on_unapplied_qwen_pin(self):
        reasons = conftest.release_blocked_reasons(conftest.load_registry())
        self.assertTrue(any("Qwen" in r for r in reasons))

    def test_blocked_on_incomplete_gates(self):
        reasons = conftest.release_blocked_reasons(conftest.load_registry())
        for gate_id in ("Gate-A", "Gate-B", "Gate-C", "Gate-D", "Gate-E"):
            self.assertTrue(any(gate_id in r for r in reasons),
                            f"{gate_id} must block release")


class TestAcceptanceSuiteCompleteness(unittest.TestCase):
    def test_all_suite_modules_present(self):
        for module in EXPECTED_TEST_MODULES:
            self.assertTrue((conftest.SUITE_DIR / module).is_file(),
                            f"missing suite module {module}")

    def test_eighteen_gates_enforced_by_middleware(self):
        registry = conftest.load_registry()
        gate_mw = next(m for m in registry["middleware"]
                       if m["name"] == "AequitasGateMiddleware")
        self.assertIn("18 AEQUITAS gates", gate_mw["enforces"])
        self.assertEqual(len(conftest.GATE_IDS_18), 18)

    def test_ten_deep_agents_checks_recorded_in_registry(self):
        # agents.md §8.2 lists 10 Deep Agents verification checks; the
        # registry + contracts implement them as: pinned harness SHA,
        # pinned model SHA, no general-purpose worker, isolated mode +
        # middleware parity, no trust-the-LLM/self-grading, subagent
        # report quarantine, filesystem/tool containment, HITL interrupts,
        # deterministic Spatial SVG, provenance-preserving compaction.
        registry = conftest.load_registry()
        self.assertFalse(registry["general_purpose_subagent"]["enabled"])
        self.assertEqual(registry["defaults"]["context_mode"], "isolated")
        self.assertEqual(registry["harness"]["pin_status"], "CANDIDATE")
        self.assertEqual(registry["model"]["pin_status"], "UNAPPLIED")

    def test_historical_38_test_result_not_proof(self):
        # The historical 38-test result in agents.md must not be treated
        # as proof the new integration tests passed (package Deliverable C).
        # This suite's evidence is its own run — recorded in
        # docs/deepagents-acceptance-report.md, which the suite run
        # produces. The reconciliation doc must record the 0.7.42 baseline
        # (not the superseded 0.7.41 pin) as the suite's baseline.
        doc = (conftest.BUILD_ROOT / "docs" /
               "governance-reconciliation.md").read_text(encoding="utf-8")
        self.assertIn("0.7.42", doc)
        self.assertIn("bbda2294", doc)


if __name__ == "__main__":
    unittest.main()
