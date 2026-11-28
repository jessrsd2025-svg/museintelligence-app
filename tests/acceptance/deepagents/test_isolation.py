# test_isolation.py — Isolated-mode and context-quarantine assertions.
#
# Source: agents.md §2.1, §2.8, §8.2 check 4; registry defaults
# (context_mode isolated); ChatGPT reconciliation package Deliverable C
# (test_isolation.py: parent sentinel must not leak into isolated children).

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


def build_isolated_child_context(parent_context, task_description):
    """Reference isolated-context construction (agents.md §2.8).

    An isolated child receives ONLY the delegated TaskToolSchema description.
    Parent history, prompts, secrets and raw transcripts are stripped.
    """
    stripped = ("messages", "todos", "structured_response", "skills_metadata",
                "pinned_skills", "_skill_tools_disclosed",
                "_deepagents_forked_context", "rubric")
    child = {k: v for k, v in parent_context.items() if k not in stripped}
    child.pop("parent_secret", None)
    child["task_description"] = task_description
    return child


class TestIsolatedMode(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.contracts = conftest.load_contracts()

    def test_registry_default_isolated(self):
        self.assertEqual(self.registry["defaults"]["context_mode"], "isolated")

    def test_every_agent_isolated(self):
        for agent in self.registry["agents"]:
            self.assertEqual(
                self.contracts[agent["name"]]["context_mode"], "isolated")

    def test_fork_mode_rejected(self):
        # mode="fork" replays parent history and inherits parent middleware
        # (agents.md §2.8) — it must not appear as any agent's context mode.
        for name, contract in self.contracts.items():
            self.assertNotEqual(contract["context_mode"], "fork",
                                f"{name} must not use fork mode")


class TestParentContextNotInherited(unittest.TestCase):
    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_parent_secret_sentinel_not_inherited(self):
        parent = {
            "messages": ["parent history"],
            "parent_secret": conftest.PARENT_SECRET_SENTINEL,
            "todos": ["step 1"],
            "structured_response": {"x": 1},
        }
        for name in conftest.EXPECTED_AGENTS:
            child = build_isolated_child_context(parent, f"task for {name}")
            self.assertNotIn(conftest.PARENT_SECRET_SENTINEL,
                             str(child.values()),
                             f"parent secret leaked into {name}")
            self.assertNotIn("messages", child)
            self.assertNotIn("structured_response", child)

    def test_child_receives_only_task_description(self):
        parent = {"messages": ["history"], "parent_secret": "s3cr3t"}
        child = build_isolated_child_context(parent, "ingest this source")
        self.assertEqual(set(child), {"task_description"})

    def test_child_results_do_not_expose_raw_transcripts(self):
        # No contract output schema carries a transcript / raw-message field.
        for name, contract in self.contracts.items():
            fields = contract["outputs"].get("fields", [])
            for field in fields:
                self.assertNotIn("transcript", field)
                self.assertNotIn("raw_message", field)


class TestMiddlewareNonInheritance(unittest.TestCase):
    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_every_child_explicitly_binds_both_middleware(self):
        # Isolated specs do NOT inherit the parent middleware list, so each
        # contract must bind Provenance + AEQUITAS itself (agents.md §2.1).
        for name, contract in self.contracts.items():
            self.assertIn("ProvenanceMiddleware", contract["middleware"])
            self.assertIn("AequitasGateMiddleware", contract["middleware"])

    def test_registry_records_non_inheritance_rule(self):
        note = self.registry_note()
        self.assertIn("do NOT inherit", note)

    def registry_note(self):
        return conftest.load_registry()["middleware_assembly_note"]


class TestToolsExplicitNotInherited(unittest.TestCase):
    def test_every_contract_declares_tools_explicitly(self):
        # Verified mechanism (0.7.42 reconciliation): subagent tools
        # inherit from the parent if omitted. Every contract declares its
        # tools explicitly, so no agent runs on inherited tools.
        for name, contract in conftest.load_contracts().items():
            self.assertTrue(contract["tools"]["filesystem"])
            self.assertIn("filesystem", contract["tools"])
            self.assertIn("custom", contract["tools"])


class TestAsyncDisabled(unittest.TestCase):
    def test_async_subagents_disabled(self):
        registry = conftest.load_registry()
        self.assertFalse(registry["async_subagents"]["enabled"])

    def test_no_contract_enables_async(self):
        # AsyncSubAgentMiddleware is deferred/optional (agents.md §2.8);
        # no contract may name it as enabled.
        for name, contract in conftest.load_contracts().items():
            self.assertNotIn("AsyncSubAgentMiddleware", contract["middleware"])


if __name__ == "__main__":
    unittest.main()
