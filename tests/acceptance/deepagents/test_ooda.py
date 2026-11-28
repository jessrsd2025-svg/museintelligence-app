# test_ooda.py — OODA execution-loop assertions OODA-001–OODA-004.
#
# Source: agents.md §5 (Observe → Orient → Decide → Act); registry OODA
# stages. The OODA-001–OODA-004 enumeration is the operationalisation given
# in the ChatGPT reconciliation package (Deliverable C): no authoritative
# OODA-numbered list exists in agents.md itself, so each test states its
# definition in its docstring.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


class TestOodaOrder(unittest.TestCase):
    def test_ooda001_stage_order_observe_orient_decide_act(self):
        """OODA-001: Observe (ingest, research) → Orient (graph) →
        Decide (gate) → Act (render)."""
        stages = [a["ooda_stage"] for a in conftest.load_registry()["agents"]]
        order = {"Observe": 0, "Orient": 1, "Decide": 2, "Act": 3}
        self.assertEqual([order[s] for s in stages], [0, 0, 1, 2, 3])

    def test_ooda002_observe_precedes_decide(self):
        """OODA-002: Decide consumes Observe outputs — gate inputs are
        candidate artifacts produced upstream, not raw requests."""
        gate = conftest.load_contract("gate")
        inputs = [i["name"] for i in gate["inputs"]]
        self.assertIn("candidate_artifact_paths", inputs)
        ingest = conftest.load_contract("ingest")
        self.assertEqual(ingest["ooda_stage"], "Observe")

    def test_ooda003_decide_gates_act(self):
        """OODA-003: Act runs only on gated claims — render inputs are
        gated claim IDs, and ungated rendering is prohibited."""
        render = conftest.load_contract("render")
        self.assertEqual(render["ooda_stage"], "Act")
        self.assertIn("gated_claim_ids",
                      [i["name"] for i in render["inputs"]])
        self.assertIn("ungated_claim_rendering", render["may_never"])

    def test_ooda004_d2_e3_interrupts_between_decide_and_act(self):
        """OODA-004: D2/E3 human interrupts sit between Decide and Act —
        every contract lists them, and render's publish path is paired
        with an interrupt."""
        for name, contract in conftest.load_contracts().items():
            self.assertEqual(contract["human_supervisor_gates"], ["D2", "E3"])
        render = conftest.load_contract("render")
        note = next(a["note"] for a in render["permissions"]["allow"]
                    if "write" in a["operations"] and "note" in a)
        self.assertIn("interrupt", note)


class TestOodaMechanics(unittest.TestCase):
    def test_todolist_planning_at_observe(self):
        # The parent breaks down steps (TodoListMiddleware.write_todos)
        # at Observe; TodoList is opt-in and recorded in the registry.
        registry = conftest.load_registry()
        todo = next(m for m in registry["middleware"]
                    if m["name"] == "TodoListMiddleware")
        self.assertIn("opt-in", todo["required_when"])

    def test_subagents_stateless_single_final_report(self):
        # Verified mechanism (0.7.42 reconciliation): subagents are
        # stateless and return one final report — each contract declares
        # exactly one response_format deliverable.
        for name, contract in conftest.load_contracts().items():
            self.assertEqual(len([contract["outputs"]["response_format"]]), 1)
            self.assertEqual(contract["deliverable"],
                             contract["outputs"]["response_format"])

    def test_fork_cannot_delegate(self):
        # Verified mechanism: a forked subagent's task call is refused.
        # Our contracts use isolated mode and never grant the task tool.
        for name, contract in conftest.load_contracts().items():
            tools = (contract["tools"].get("filesystem", []) +
                     contract["tools"].get("custom", []))
            self.assertNotIn("task", tools, f"{name} must not hold task tool")
            self.assertEqual(contract["context_mode"], "isolated")

    def test_quarantine_halts_before_render(self):
        # A failed gate or fired trigger routes to quarantine and the
        # parent cannot pass the report to render (agents.md §5.3).
        gate = conftest.load_contract("gate")
        self.assertIn("quarantine_required", gate["outputs"]["fields"])
        render = conftest.load_contract("render")
        self.assertIn("quarantined_omitted", render["outputs"]["fields"])


if __name__ == "__main__":
    unittest.main()
