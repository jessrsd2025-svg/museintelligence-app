# test_permissions.py — Filesystem/tool permission assertions.
#
# Source: agents.md §1.4 items 4–5, §2.2–§2.7, §8.2 check 7; registry
# per-agent read/write paths; governance/policy_conflict_register.md
# PC-004 (FilesystemPermission does not cover custom tools, MCP tools, or
# sandbox execute; gate /** read needs a security review).

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


def write_allowed(contract, path):
    for allow in contract["permissions"]["allow"]:
        if "write" in allow["operations"] and conftest.path_covered(
                allow["paths"], path):
            return True
    return False


def read_allowed(contract, path):
    for allow in contract["permissions"]["allow"]:
        if "read" in allow["operations"] and conftest.path_covered(
                allow["paths"], path):
            return True
    return False


class TestNoDeleteAnywhere(unittest.TestCase):
    def test_delete_excluded_from_every_agent(self):
        for name, contract in conftest.load_contracts().items():
            self.assertIn("delete", contract["tools"]["prohibited_tools"])
        for agent in conftest.load_registry()["agents"]:
            self.assertNotIn("delete", agent["tools"])

    def test_delete_prohibited_globally(self):
        self.assertIn("FILE_DELETE", conftest.load_registry()["prohibited"])


class TestCatchAllDeny(unittest.TestCase):
    def test_every_contract_ends_with_catch_all_deny(self):
        # FilesystemPermission is first-match-wins with a PERMISSIVE default
        # (agents.md §1.4 item 5): every policy MUST end in a catch-all deny.
        for name, contract in conftest.load_contracts().items():
            deny = contract["permissions"]["deny"]
            self.assertTrue(deny, f"{name} has no deny rules")
            last = deny[-1]
            self.assertIn("/**", last["paths"], f"{name} lacks catch-all deny")

    def test_catch_all_deny_note_present(self):
        for name, contract in conftest.load_contracts().items():
            notes = " ".join(
                str(d) for d in contract["permissions"]["deny"])
            self.assertIn("Catch-all", notes, f"{name} deny lacks catch-all note")


class TestPerAgentBounds(unittest.TestCase):
    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_ingest_cannot_write_registry(self):
        ingest = self.contracts["ingest"]
        self.assertEqual(ingest["write_paths"], [])
        self.assertFalse(write_allowed(ingest, "/data/registry.json"))
        self.assertFalse(write_allowed(ingest, "/data/envelopes/x.json"))
        self.assertFalse(write_allowed(ingest, "/wiki/index.md"))
        self.assertTrue(read_allowed(ingest, "/data/documents/paper.md"))

    def test_research_notes_only_no_source_overwrite(self):
        research = self.contracts["research"]
        self.assertEqual(research["write_paths"], ["/data/documents/notes/**"])
        self.assertTrue(write_allowed(research, "/data/documents/notes/n1.md"))
        self.assertFalse(write_allowed(research, "/data/documents/paper.md"))
        self.assertFalse(write_allowed(research, "/data/registry.json"))
        self.assertIn("edit_file", research["tools"]["prohibited_tools"])
        self.assertIn("overwrite_existing_source_documents",
                      research["may_never"])

    def test_graph_has_no_write_permissions(self):
        graph = self.contracts["graph"]
        self.assertEqual(graph["write_paths"], [])
        for path in ("/data/registry.json", "/docs/map.svg", "/wiki/index.md"):
            self.assertFalse(write_allowed(graph, path))
        self.assertTrue(read_allowed(graph, "/docs/repository-mcp-map.svg"))

    def test_gate_cannot_modify_quarantine_directly(self):
        gate = self.contracts["gate"]
        self.assertEqual(gate["write_paths"], [])
        self.assertFalse(write_allowed(gate, "/data/quarantine.json"))
        self.assertIn("direct_quarantine_mutation", gate["may_never"])
        # Quarantine writes are executed deterministically by
        # AequitasGateMiddleware / parent quarantine.py, never by gate.
        self.assertIn("quarantine.py", gate["permissions"]["deny"][-1].get("note", ""))

    def test_render_write_bounded_to_renderings_and_wiki(self):
        render = self.contracts["render"]
        self.assertEqual(sorted(render["write_paths"]),
                         ["/data/renderings/**", "/wiki/**"])
        self.assertTrue(write_allowed(render, "/data/renderings/brief.md"))
        self.assertTrue(write_allowed(render, "/wiki/index.md"))
        self.assertFalse(write_allowed(render, "/data/envelopes/e1.json"))
        self.assertFalse(write_allowed(render, "/data/registry.json"))
        self.assertIn("git_publish", render["may_never"])
        self.assertIn("wordpress_publish", render["may_never"])

    def test_gate_broad_read_flagged_for_security_review(self):
        # PC-004 OPEN: gate's /** read access needs an explicit security
        # review and should be narrowed. The contract must record that.
        gate = self.contracts["gate"]
        self.assertEqual(gate["read_paths"], ["/**"])
        self.assertIn("PC-004", gate["permissions"]["note"])
        self.assertIn("/**/.env", gate["read_exclusions"])
        self.assertIn("/**/credentials*", gate["read_exclusions"])
        # Secrets are denied even though /** is allowed: deny rules cover them.
        deny_read = [d for d in gate["permissions"]["deny"]
                     if "read" in d["operations"]]
        self.assertTrue(any("/**/.env" in d["paths"] for d in deny_read))


class TestPermissionsReplaceNotMerge(unittest.TestCase):
    """Verified (0.7.42 reconciliation): a subagent's permissions, when
    specified, REPLACE the parent's permissions entirely (not a merge).
    Every contract must therefore declare a complete, self-contained
    permission set — allow rules plus a catch-all deny — and must not rely
    on inheriting any parent permission."""

    def test_every_contract_declares_complete_permission_set(self):
        for name, contract in conftest.load_contracts().items():
            perms = contract["permissions"]
            self.assertTrue(perms["allow"], f"{name} allow must be non-empty")
            self.assertTrue(perms["deny"], f"{name} deny must be non-empty")
            self.assertIn("/**", perms["deny"][-1]["paths"],
                          f"{name} must end in a catch-all deny")

    def test_no_contract_relies_on_parent_permissions(self):
        for name, contract in conftest.load_contracts().items():
            note = str(contract["permissions"])
            self.assertNotIn("inherit", note.lower(),
                             f"{name} must not rely on inherited permissions")


class TestDeleteStrippedViaAllowlist(unittest.TestCase):
    def test_delete_absent_from_every_tools_allowlist(self):
        # delete (>=0.7) is hidden via excluded_tools or a
        # FilesystemMiddleware tools allowlist. Our contracts specify an
        # explicit tools allowlist per agent; delete must not be in it.
        for name, contract in conftest.load_contracts().items():
            self.assertNotIn("delete", contract["tools"]["filesystem"])
            self.assertNotIn("delete", contract["tools"].get("custom", []))

    def test_tools_specified_explicitly_not_inherited(self):
        # Verified mechanism: subagent tools inherit from the parent if
        # omitted. Our contracts specify tools explicitly per agent —
        # correct (explicit is safer than inherited).
        for name, contract in conftest.load_contracts().items():
            self.assertTrue(contract["tools"]["filesystem"],
                            f"{name} must declare filesystem tools explicitly")


class TestCustomToolsAndSandbox(unittest.TestCase):
    def test_gate_execute_whitelisted_to_linter_only(self):
        gate = conftest.load_contract("gate")
        note = gate["tools"]["custom_note"]
        self.assertIn("whitelisted solely", note)
        self.assertIn("aequitas_gate_linter", note)
        self.assertIn("read-only", note)

    def test_graph_execute_read_only_no_write_cypher(self):
        graph = conftest.load_contract("graph")
        note = graph["tools"]["custom_note"]
        self.assertIn("read-only", note)
        for keyword in ("CREATE", "MERGE", "SET", "DELETE", "REMOVE", "DROP"):
            self.assertIn(keyword, note,
                          f"graph note must forbid write Cypher {keyword}")

    def test_filesystem_permission_does_not_cover_custom_tools(self):
        # PC-004: permissions govern filesystem tools only. Every custom
        # tool must therefore be individually whitelisted in its contract.
        for name, contract in conftest.load_contracts().items():
            custom = contract["tools"].get("custom", [])
            for tool in custom:
                self.assertNotIn(tool, contract["tools"]["filesystem"])
            if name in ("gate", "graph"):
                self.assertIn("custom_note", contract["tools"])


if __name__ == "__main__":
    unittest.main()
