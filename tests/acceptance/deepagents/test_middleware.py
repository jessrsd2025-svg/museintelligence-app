# test_middleware.py — Middleware stack assertions MW-001–MW-008.
#
# Source: agents.md §1.4, §3.2 (exact assembly order), §3.3–§3.5;
# registry middleware assembly; governance/policy_conflict_register.md
# PC-008. The MW-001–MW-008 enumeration is the operationalisation given in
# the ChatGPT reconciliation package (Deliverable C): no authoritative
# MW-numbered list exists in agents.md itself, so each test below states
# its definition in its docstring.
#
# Static assertions run against the committed YAML. Compiled-graph checks
# (actual deepagents middleware objects, hook invocation) REQUIRE the
# runtime and skip gracefully while it is absent.

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

RUNTIME_TEST = unittest.skipUnless(
    conftest.RUNTIME_AVAILABLE,
    "deepagents/langgraph runtime not installed: compiled-graph check "
    "specified, not run (see docs/deepagents-acceptance-report.md)")


def middleware_by_name(registry):
    return {m["name"]: m for m in registry["middleware"]}


class TestMiddlewareAssembly(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.mw = middleware_by_name(self.registry)

    def test_mw001_todolist_opt_in_when_planning_enabled(self):
        """MW-001: TodoListMiddleware is opt-in (since 0.7.0), slot 7."""
        todo = self.mw["TodoListMiddleware"]
        self.assertEqual(todo["assembly_slot"], 7)
        self.assertIn("opt-in", todo["required_when"])
        self.assertIn("explicitly passed", todo["note"])

    def test_mw002_provenance_before_aequitas(self):
        """MW-002: ProvenanceMiddleware (slot 8) runs before AEQUITAS (9)."""
        self.assertLess(self.mw["ProvenanceMiddleware"]["assembly_slot"],
                        self.mw["AequitasGateMiddleware"]["assembly_slot"])
        self.assertEqual(self.mw["ProvenanceMiddleware"]["assembly_slot"], 8)
        self.assertEqual(self.mw["AequitasGateMiddleware"]["assembly_slot"], 9)

    def test_mw003_aequitas_before_hitl(self):
        """MW-003: AEQUITAS (slot 9) runs before HumanInTheLoop (tail, 15).

        agents.md §3.2 places HumanInTheLoopMiddleware at tail slot 15,
        after the caller-merge slots. The registry records the caller slots;
        the HITL position is asserted here against agents.md §3.2 and the
        compiled-graph verification is a runtime test (skipped below).
        """
        self.assertLess(self.mw["AequitasGateMiddleware"]["assembly_slot"], 15)
        self.assertEqual(self.mw["Neo4jContextMiddleware"]["assembly_slot"], 10)

    def test_mw004_child_middleware_injection(self):
        """MW-004: every isolated subagent explicitly binds both middleware."""
        for name, contract in conftest.load_contracts().items():
            self.assertIn("ProvenanceMiddleware", contract["middleware"])
            self.assertIn("AequitasGateMiddleware", contract["middleware"])
            self.assertTrue(
                self.mw["ProvenanceMiddleware"]["mandatory_on_every_subagent"])
            self.assertTrue(
                self.mw["AequitasGateMiddleware"]["mandatory_on_every_subagent"])

    def test_mw005_memory_middleware_read_only(self):
        """MW-005: MemoryMiddleware loads AGENTS.md read-only.

        Static part: no contract grants any write under /memories/**.
        Runtime part (compiled MemoryMiddleware + /memories/AGENTS.md lock,
        agents.md §1.4 item 9) is a skipped runtime test.
        """
        for name, contract in conftest.load_contracts().items():
            for path in contract["write_paths"]:
                self.assertFalse(conftest.path_matches("/memories/**", path),
                                 f"{name} must not write under /memories/")
            for allow in contract["permissions"]["allow"]:
                if "write" in allow["operations"]:
                    for path in allow["paths"]:
                        self.assertFalse(
                            conftest.path_matches("/memories/**", path))

    def test_mw006_policy_wrapper_on_custom_tools(self):
        """MW-006: custom tools are enumerated per contract (PolicyWrapper
        target set); no agent may invoke an unlisted custom tool."""
        registry = self.registry
        for agent in registry["agents"]:
            contract = conftest.load_contract(agent["name"])
            custom = set(contract["tools"].get("custom", []))
            self.assertEqual(custom, set(agent["tools"]) -
                             set(contract["tools"].get("filesystem", [])))

    def test_mw007_unsupported_content_rejected(self):
        """MW-007: unsupported content is rejected/safely handled.

        Static part: ingest rejects .pdf until Phase 3 (agents.md §2.3).
        Runtime part (UnsupportedContentMiddleware in the compiled graph)
        is a skipped runtime test.
        """
        ingest = conftest.load_contract("ingest")
        self.assertIn("ingest_pdf_silently", ingest["may_never"])

    def test_mw008_model_refusal_handled_without_bypass(self):
        """MW-008: model refusals must not be bypassed; no LLM self-grading."""
        for name, contract in conftest.load_contracts().items():
            self.assertNotIn("RubricMiddleware", contract["middleware"])
        gate = conftest.load_contract("gate")
        self.assertIn("LLM_self_grading", gate["may_never"])
        self.assertIn("self_certify_or_waive_failed_gate", gate["may_never"])

    def test_provenance_middleware_requires_triad(self):
        prov = self.mw["ProvenanceMiddleware"]
        self.assertEqual(prov["requires"], conftest.PROVENANCE_TRIAD)
        self.assertEqual(prov["hook"], "wrap_tool_call")

    def test_aequitas_middleware_hooks(self):
        gate_mw = self.mw["AequitasGateMiddleware"]
        self.assertEqual(gate_mw["hooks"],
                         ["before_agent", "wrap_tool_call", "after_agent"])
        self.assertIn("18 AEQUITAS gates", gate_mw["enforces"])
        self.assertIn("6 interdiction triggers", gate_mw["enforces"])

    def test_neo4j_middleware_never_writes(self):
        neo = self.mw["Neo4jContextMiddleware"]
        self.assertFalse(neo["mandatory_on_every_subagent"])
        self.assertIn("Never opens a read-write Neo4j session", neo["note"])

    def test_assembly_order_canonical(self):
        slots = [(m["assembly_slot"], m["name"])
                 for m in self.registry["middleware"]]
        self.assertEqual([s for s, _ in sorted(slots)], [7, 8, 9, 10])
        self.assertEqual([n for _, n in sorted(slots)], [
            "TodoListMiddleware", "ProvenanceMiddleware",
            "AequitasGateMiddleware", "Neo4jContextMiddleware",
        ])


class TestMiddlewareRuntime(unittest.TestCase):
    """Compiled-graph checks — specified, skipped without the runtime."""

    @RUNTIME_TEST
    def test_compiled_graph_middleware_order(self):
        self.fail("runtime test: verify compiled create_deep_agent graph "
                  "orders TodoList(7) < Provenance(8) < AequitasGate(9) "
                  "< Neo4jContext(10) < Memory(14) < HITL(15)")

    @RUNTIME_TEST
    def test_aequitas_hooks_fire_on_tool_calls(self):
        self.fail("runtime test: AequitasGateMiddleware before_agent / "
                  "wrap_tool_call / after_agent hooks fire on task calls")

    @RUNTIME_TEST
    def test_unsupported_content_middleware_present(self):
        self.fail("runtime test: UnsupportedContentMiddleware rejects or "
                  "safely handles unsupported content without bypass")

    @RUNTIME_TEST
    def test_model_refusal_returns_notice_not_crash(self):
        self.fail("runtime test: child subagent refusal returns a structured "
                  "refusal notice; parent refusal raises ModelRefusalError "
                  "unless caught (agents.md §1.4 item 8)")


if __name__ == "__main__":
    unittest.main()
