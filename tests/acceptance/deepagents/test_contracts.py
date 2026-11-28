# test_contracts.py — Binding task-contract assertions.
#
# Source: agents/contracts/*.yaml; agents.md §2.3–§2.7; registry
# MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0. Every contract must bind the
# registry, its OODA stage, its deliverable, its tools/permissions, and
# both mandatory middleware explicitly (isolated specs do not inherit).

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

MANDATORY_MIDDLEWARE = ["ProvenanceMiddleware", "AequitasGateMiddleware"]


class TestContractFiles(unittest.TestCase):
    def test_all_five_contract_files_exist(self):
        for name in conftest.EXPECTED_AGENTS:
            path = conftest.CONTRACTS_DIR / f"{name}.yaml"
            self.assertTrue(path.is_file(), f"missing contract {path}")

    def test_registry_references_match_files(self):
        registry = conftest.load_registry()
        for agent in registry["agents"]:
            path = conftest.BUILD_ROOT / agent["contract"]
            self.assertTrue(path.is_file(), f"missing {path}")


class TestContractBinding(unittest.TestCase):
    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_name_matches_file(self):
        for name, contract in self.contracts.items():
            self.assertEqual(contract["name"], name)

    def test_registry_id_and_version(self):
        for name, contract in self.contracts.items():
            self.assertEqual(contract["registry"], conftest.REGISTRY_ID)
            self.assertEqual(contract["registry_version"], conftest.REGISTRY_VERSION)

    def test_context_mode_isolated_everywhere(self):
        for name, contract in self.contracts.items():
            self.assertEqual(contract["context_mode"], "isolated",
                             f"{name} must be isolated")

    def test_no_fork_mode_anywhere(self):
        for name, contract in self.contracts.items():
            self.assertNotEqual(contract["context_mode"], "fork")
            self.assertNotIn("fork", str(contract.get("may_never", [])))

    def test_ooda_stage_matches_registry(self):
        registry = conftest.load_registry()
        stages = {a["name"]: a["ooda_stage"] for a in registry["agents"]}
        for name, contract in self.contracts.items():
            self.assertEqual(contract["ooda_stage"], stages[name])
            self.assertEqual(contract["ooda_stage"], conftest.EXPECTED_OODA[name])

    def test_response_format_matches_registry_deliverable(self):
        for name, contract in self.contracts.items():
            self.assertEqual(contract["outputs"]["response_format"],
                             conftest.EXPECTED_DELIVERABLES[name])
            self.assertEqual(contract["deliverable"],
                             conftest.EXPECTED_DELIVERABLES[name])

    def test_required_fields_present(self):
        required = ["name", "ooda_stage", "context_mode", "registry",
                    "registry_version", "purpose", "inputs", "outputs",
                    "tools", "permissions", "read_paths", "write_paths",
                    "middleware", "may_never", "deliverable",
                    "human_supervisor_gates"]
        for name, contract in self.contracts.items():
            for field in required:
                self.assertIn(field, contract, f"{name} missing {field}")

    def test_inputs_have_required_flags(self):
        for name, contract in self.contracts.items():
            self.assertTrue(contract["inputs"], f"{name} has no inputs")
            for inp in contract["inputs"]:
                self.assertIn("name", inp)
                self.assertIn("required", inp)
                self.assertIsInstance(inp["required"], bool)

    def test_human_supervisor_gates_d2_e3(self):
        for name, contract in self.contracts.items():
            self.assertEqual(contract["human_supervisor_gates"], ["D2", "E3"])


class TestContractMiddlewareBinding(unittest.TestCase):
    """Isolated specs do NOT inherit the parent middleware list (agents.md §2.1)."""

    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_every_contract_binds_both_mandatory_middleware(self):
        for name, contract in self.contracts.items():
            for mw in MANDATORY_MIDDLEWARE:
                self.assertIn(mw, contract["middleware"],
                              f"{name} must explicitly bind {mw}")

    def test_neo4j_middleware_only_on_graph(self):
        for name, contract in self.contracts.items():
            if name == "graph":
                self.assertIn("Neo4jContextMiddleware", contract["middleware"])
            else:
                self.assertNotIn("Neo4jContextMiddleware", contract["middleware"],
                                 f"{name} must omit Neo4jContextMiddleware")

    def test_middleware_note_states_non_inheritance(self):
        for name, contract in self.contracts.items():
            self.assertIn("do NOT inherit", contract["middleware_note"])


class TestContractToolsMatchRegistry(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.contracts = conftest.load_contracts()
        self.reg_tools = {a["name"]: set(a["tools"])
                          for a in self.registry["agents"]}

    def test_contract_tools_subset_of_registry_tools(self):
        for name, contract in self.contracts.items():
            declared = set(contract["tools"].get("filesystem", []))
            declared |= set(contract["tools"].get("custom", []))
            # Optional custom tools are contracted separately (research).
            declared -= set(contract["tools"].get("optional_custom", []))
            self.assertEqual(declared, self.reg_tools[name],
                             f"{name} tools diverge from registry")

    def test_prohibited_tools_include_delete_and_execute(self):
        for name, contract in self.contracts.items():
            prohibited = contract["tools"]["prohibited_tools"]
            self.assertIn("delete", prohibited, f"{name} must prohibit delete")
            self.assertIn("execute", prohibited, f"{name} must prohibit execute")

    def test_read_file_present_for_every_agent(self):
        # FilesystemMiddleware raises ValueError if read_file is omitted
        # (agents.md §2.2 note).
        for name, contract in self.contracts.items():
            self.assertIn("read_file", contract["tools"]["filesystem"])


class TestContractSpecialists(unittest.TestCase):
    def setUp(self):
        self.contracts = conftest.load_contracts()

    def test_specialist_union_is_the_six_roles(self):
        union = set()
        for contract in self.contracts.values():
            union.update(contract.get("specialist_responsibilities", []))
        self.assertEqual(union, set(conftest.SIX_SPECIALISTS))

    def test_expected_specialists_per_contract(self):
        self.assertEqual(self.contracts["ingest"]["specialist_responsibilities"],
                         ["primary_source_researcher"])
        self.assertEqual(self.contracts["graph"]["specialist_responsibilities"],
                         ["graph_context_reader"])
        self.assertEqual(sorted(self.contracts["research"]["specialist_responsibilities"]),
                         ["chainlink_observer", "contradiction_analyst"])
        self.assertEqual(sorted(self.contracts["gate"]["specialist_responsibilities"]),
                         ["adversarial_critic", "contradiction_analyst",
                          "provenance_auditor"])
        self.assertEqual(self.contracts["render"]["specialist_responsibilities"], [])


if __name__ == "__main__":
    unittest.main()
