# test_registry.py — Canonical five-agent registry assertions.
#
# Source: agents/registry.yaml (MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0);
# agents.md §2.2, §2.8, §8.2 checks 3–4; ChatGPT reconciliation package
# Deliverable B; governance/policy_conflict_register.md PC-006 (RESOLVED).

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


class TestRegistryIdentity(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()

    def test_registry_id_and_version(self):
        self.assertEqual(self.registry["registry_id"], conftest.REGISTRY_ID)
        self.assertEqual(self.registry["version"], conftest.REGISTRY_VERSION)

    def test_registry_status_approved_by_human_supervisor(self):
        self.assertEqual(self.registry["registry_status"], "APPROVED")
        self.assertEqual(self.registry["approved_on"], "2026-11-28")
        # human_supervisor is the authority record (outside the registry);
        # the approving identity is recorded per decision in approvals.
        hs = self.registry["human_supervisor"]
        self.assertTrue(hs["outside_registry"])
        approvals = {a["decision"]: a for a in self.registry["approvals"]}
        self.assertEqual(approvals["PC-001 fail-closed"]["approved_by"],
                         "Jesse Marshall")
        self.assertEqual(
            approvals["Five canonical subagents confirmed"]["approved_by"],
            "Jesse Marshall")

    def test_baseline_and_spec_commits_recorded(self):
        self.assertEqual(self.registry["baseline_commit"], "01d10f8")
        self.assertEqual(self.registry["registry_commit"], "7855740")
        self.assertEqual(self.registry["governance_constitution"], "AGENTS.md")
        self.assertEqual(self.registry["runtime_spec"], "agents.md")

    def test_six_tier_precedence_order(self):
        self.assertEqual(self.registry["precedence"], [
            "HUMAN_APPROVED_POLICY",
            "AGENTS_MD",
            "AEQUITAS_GATE",
            "TASK_CONTRACT",
            "CHAIN_DISPATCH",
            "MODEL_PREFERENCE",
        ])


class TestExactlyFiveAgents(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.agents = {a["name"]: a for a in self.registry["agents"]}

    def test_exactly_five_agents(self):
        self.assertEqual(len(self.registry["agents"]), 5)
        self.assertEqual(sorted(self.agents), sorted(conftest.EXPECTED_AGENTS))

    def test_no_duplicate_agent_names(self):
        names = [a["name"] for a in self.registry["agents"]]
        self.assertEqual(len(names), len(set(names)))

    def test_unknown_agent_rejected(self):
        # The registry is a closed set: only the five names are dispatchable.
        for unknown in ("general_purpose", "general-purpose", "subagent",
                        "orchestrator", "writer", "critic"):
            self.assertNotIn(unknown, self.agents)

    def test_each_agent_has_contract_and_deliverable(self):
        for name, agent in self.agents.items():
            self.assertEqual(agent["contract"], f"agents/contracts/{name}.yaml")
            self.assertEqual(agent["deliverable"], agent["response_format"])
            self.assertEqual(agent["deliverable"],
                             conftest.EXPECTED_DELIVERABLES[name])
            self.assertEqual(agent["ooda_stage"], conftest.EXPECTED_OODA[name])

    def test_general_purpose_subagent_disabled(self):
        # Assert the REGISTRY declares the general-purpose subagent
        # disabled. Do NOT assert the exact Python disable mechanism
        # (GeneralPurposeSubagentProfile(enabled=False)) exists in
        # subagents.py: it was not found there; it lives in the
        # profiles/graph module and must be verified in graph.py at
        # build time (deepagents-0.7.42-reconciliation.md caveat).
        gp = self.registry["general_purpose_subagent"]
        self.assertFalse(gp["enabled"])
        self.assertIn("Disabled", gp["note"])

    def test_harness_baseline_is_0742(self):
        # Baseline update 2026-11-28: 0.7.42, not the 0.7.41 inspection.
        harness = self.registry["harness"]
        self.assertEqual(harness["baseline_version"], "0.7.42")
        self.assertEqual(harness["baseline_released"], "2026-11-26")
        self.assertEqual(harness["inspected_version"], "0.7.41")
        self.assertIn("Historical", harness["inspected_note"])

    def test_harness_pin_is_bbda2294_not_superseded_pin(self):
        harness = self.registry["harness"]
        self.assertEqual(harness["pin_candidate"],
                         "bbda2294c784600b507551eb7858d42de44b75d8")
        self.assertEqual(harness["superseded_pin"],
                         "87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a")
        self.assertNotEqual(harness["pin_candidate"], harness["superseded_pin"])

    def test_async_subagents_disabled_phase_one(self):
        self.assertFalse(self.registry["async_subagents"]["enabled"])

    def test_defaults_isolated_no_graph_mutation_no_autopromotion(self):
        defaults = self.registry["defaults"]
        self.assertEqual(defaults["context_mode"], "isolated")
        self.assertFalse(defaults["graph_mutation_authorized"])
        self.assertFalse(defaults["c2_mutation_authorized"])
        self.assertEqual(defaults["epistemic_tag"], "GENERATED_ANALYSIS")
        self.assertTrue(defaults["human_review_required"])


class TestProhibitedActions(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()

    def test_global_prohibitions(self):
        prohibited = self.registry["prohibited"]
        for item in (
            "VERIFIED_FACT_AUTOPROMOTION",
            "CAUSAL_GRAPH_EDGES",
            "FILE_DELETE",
            "HOST_SHELL_EXECUTION",
            "AUTONOMOUS_GIT_PUBLISH",
            "AUTONOMOUS_WORDPRESS_PUBLISH",
            "AUTONOMOUS_NEO4J_MIGRATION",
        ):
            self.assertIn(item, prohibited)

    def test_no_agent_lists_delete_or_execute_as_allowed_tool(self):
        for agent in self.registry["agents"]:
            self.assertNotIn("delete", agent["tools"])
            self.assertNotIn("execute", agent["tools"])

    def test_publishing_and_graph_mutation_are_may_never_not_tools(self):
        # git/WordPress publish and graph mutation must never appear as a
        # granted tool; where they are named at all it is in may_never.
        for agent in self.registry["agents"]:
            for forbidden in ("git_publish", "wordpress_publish",
                              "graph_mutation"):
                self.assertNotIn(forbidden, agent["tools"])


class TestSixSpecialistMappings(unittest.TestCase):
    """PC-006 RESOLVED: six specialist roles are mappings, not subagents."""

    def setUp(self):
        self.registry = conftest.load_registry()

    def test_all_six_specialists_mapped(self):
        mappings = {m["specialist"]: m["mapped_to"]
                    for m in self.registry["six_specialist_responsibility_mappings"]}
        self.assertEqual(sorted(mappings), sorted(conftest.SIX_SPECIALISTS))

    def test_mappings_target_only_the_five_agents(self):
        for m in self.registry["six_specialist_responsibility_mappings"]:
            for target in m["mapped_to"]:
                self.assertIn(target, conftest.EXPECTED_AGENTS)

    def test_expected_mapping_targets(self):
        mappings = {m["specialist"]: m["mapped_to"]
                    for m in self.registry["six_specialist_responsibility_mappings"]}
        self.assertEqual(mappings["primary_source_researcher"], ["ingest"])
        self.assertEqual(mappings["graph_context_reader"], ["graph"])
        self.assertEqual(mappings["chainlink_observer"], ["research"])
        self.assertIn("gate", mappings["provenance_auditor"])
        self.assertEqual(sorted(mappings["contradiction_analyst"]),
                         ["gate", "research"])
        self.assertEqual(mappings["adversarial_critic"], ["gate"])

    def test_render_has_no_specialist_mapping(self):
        # No separate render (Act) specialist is created (register PC-006).
        for m in self.registry["six_specialist_responsibility_mappings"]:
            self.assertNotIn("render", m["mapped_to"])

    def test_human_supervisor_outside_registry(self):
        hs = self.registry["human_supervisor"]
        self.assertTrue(hs["outside_registry"])
        for authority in ("gate_D2_adjudication", "gate_E3_signoff",
                          "epistemic_promotion", "consequential_action_approval",
                          "governance_policy_amendment"):
            self.assertIn(authority, hs["authority"])


class TestRegistryApprovals(unittest.TestCase):
    def setUp(self):
        self.registry = conftest.load_registry()
        self.approvals = {a["decision"]: a for a in self.registry["approvals"]}

    def test_pc001_fail_closed_approved(self):
        approval = self.approvals["PC-001 fail-closed"]
        self.assertEqual(approval["status"], "APPROVED")
        self.assertEqual(approval["approved_by"], "Jesse Marshall")
        self.assertEqual(approval["amendment"], "governance/PC-001-amendment.md")

    def test_five_agents_confirmed_approved(self):
        approval = self.approvals["Five canonical subagents confirmed"]
        self.assertEqual(approval["status"], "APPROVED")
        self.assertEqual(approval["approved_by"], "Jesse Marshall")

    def test_pins_not_applied(self):
        # Qwen pin still UNAPPLIED (PC-007, OPEN). Harness pin is a
        # CANDIDATE (bbda2294…, 0.7.42 release commit): it must be
        # re-verified via TOOL-GH-01 at Gate A3 and is NEVER asserted as
        # applied/installed. PC-003 (version/pin agreement) is RESOLVED.
        self.assertEqual(self.approvals["Qwen model SHA pin"]["status"], "UNAPPLIED")
        self.assertEqual(self.approvals["Deep Agents harness pin"]["status"],
                         "CANDIDATE")
        self.assertIn("re-verified via TOOL-GH-01",
                      self.approvals["Deep Agents harness pin"]["note"])
        self.assertIn("PC-003 RESOLVED",
                      self.approvals["Deep Agents harness pin"]["note"])


if __name__ == "__main__":
    unittest.main()
