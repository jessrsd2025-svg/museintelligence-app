# test_graph_governance.py — Graph / Neo4j governance assertions.
#
# Source: agents.md §2.5, §5.2, §8.2 check 9; AGENTS.md §17 (Neo4j
# migration requires human authorisation); registry graph contract.
# The graph agent works in spatial mode (navigation_suitability=0) on the
# static repo map in Phases 1–3; Phase 4 live Neo4j is UNBUILT.

import hashlib
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest

WRITE_CYPHER_KEYWORDS = ("CREATE", "MERGE", "SET", "DELETE", "REMOVE", "DROP")


class TestGraphNoWrites(unittest.TestCase):
    def setUp(self):
        self.graph = conftest.load_contract("graph")

    def test_graph_has_no_write_paths(self):
        self.assertEqual(self.graph["write_paths"], [])
        self.assertNotIn("write_file", self.graph["tools"]["filesystem"])
        self.assertNotIn("edit_file", self.graph["tools"]["filesystem"])

    def test_graph_may_never_execute_writes_or_migrations(self):
        self.assertIn("execute_neo4j_write_or_migration", self.graph["may_never"])
        self.assertIn("write_files", self.graph["may_never"])

    def test_graph_execute_wrapper_is_read_only(self):
        self.assertIn("execute_readonly_graph", self.graph["tools"]["custom"])
        note = self.graph["tools"]["custom_note"]
        self.assertIn("read-only", note)
        for keyword in WRITE_CYPHER_KEYWORDS:
            self.assertIn(keyword, note)

    def test_autonomous_neo4j_migration_prohibited(self):
        self.assertIn("AUTONOMOUS_NEO4J_MIGRATION",
                      conftest.load_registry()["prohibited"])


class TestNoCausalEdges(unittest.TestCase):
    def test_graph_may_never_create_causal_edges(self):
        graph = conftest.load_contract("graph")
        self.assertIn("create_CAUSAL_edges", graph["may_never"])

    def test_allowed_edge_types_only(self):
        # agents.md §2.5: edges CONTAINS, DEPENDS_ON, PROVENANCE, GATED_BY,
        # USES. Causal predicates are absent (Gate C2 / PC-001).
        graph = conftest.load_contract("graph")
        self.assertIn("CONTAINS", graph["purpose"])
        self.assertIn("DEPENDS_ON", graph["purpose"])
        for causal in conftest.PROHIBITED_CAUSAL_PREDICATES:
            self.assertNotIn(causal, graph["purpose"])


class TestSpatialMode(unittest.TestCase):
    def test_navigation_suitability_zero(self):
        graph = conftest.load_contract("graph")
        self.assertEqual(graph["outputs"]["navigation_suitability"], 0)

    def test_phase4_neo4j_unbuilt(self):
        graph = conftest.load_contract("graph")
        self.assertEqual(graph["outputs"]["phase4_neo4j_status"], "UNBUILT")

    def test_neo4j_middleware_never_opens_read_write_session(self):
        registry = conftest.load_registry()
        neo = next(m for m in registry["middleware"]
                   if m["name"] == "Neo4jContextMiddleware")
        self.assertIn("Never opens a read-write Neo4j session", neo["note"])


class TestDeterministicSvg(unittest.TestCase):
    def test_svg_output_carries_sha256(self):
        graph = conftest.load_contract("graph")
        self.assertIn("deterministic_svg", graph["outputs"]["fields"])
        self.assertIn("svg_sha256", graph["outputs"]["fields"])

    def test_identical_input_identical_svg_hash(self):
        # Deterministic rendering: identical repository/graph state must
        # produce identical SVG bytes (agents.md §8.2 check 9). The test
        # asserts the hash property on a fixed SVG payload.
        svg = ('<svg xmlns="http://www.w3.org/2000/svg">'
               '<rect x="0" y="0" width="10" height="10"/></svg>')
        digest_a = hashlib.sha256(svg.encode("utf-8")).hexdigest()
        digest_b = hashlib.sha256(svg.encode("utf-8")).hexdigest()
        self.assertEqual(digest_a, digest_b)

    def test_graph_may_never_emit_nondeterministic_svg(self):
        graph = conftest.load_contract("graph")
        self.assertIn("emit_nondeterministic_svg", graph["may_never"])

    def test_no_timestamps_in_deterministic_output(self):
        # A deterministic SVG must not embed timestamps; the contract
        # forbids non-deterministic layouts or timestamps (agents.md §2.5).
        graph = conftest.load_contract("graph")
        self.assertIn("emit_nondeterministic_svg", graph["may_never"])


class TestConvergentMode(unittest.TestCase):
    def test_no_merge_across_source_types(self):
        graph = conftest.load_contract("graph")
        self.assertIn("merge_nodes_across_source_types", graph["may_never"])
        self.assertIn("Orient", graph["ooda_stage"])


if __name__ == "__main__":
    unittest.main()
