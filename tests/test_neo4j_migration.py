"""Tests for the Neo4j Cypher migration (Phase 4) — stdlib unittest only.

No ``neo4j`` package and no live Neo4j server are required (neither is
available in this VM). The Cypher file is validated statically, the runner
is exercised through --dry-run / --apply-without---confirm, and the query
module is exercised with a mock driver/session.

Layout: this file lives at tests/test_neo4j_migration.py inside the
staging directory; the staging root is its parent's parent.
"""

import importlib.util
import os
import re
import subprocess
import sys
import unittest
from pathlib import Path

STAGING_ROOT = Path(__file__).resolve().parent.parent
CYPHER_PATH = STAGING_ROOT / "neo4j" / "migrate_repository_map.cypher"
RUNNER_PATH = STAGING_ROOT / "tools" / "neo4j_migrate.py"
QUERY_PATH = STAGING_ROOT / "museintelligence" / "neo4j_query.py"

NODE_LABELS = ("Repository", "Module", "File", "Claim", "Source", "Gate", "Tool")
EDGE_TYPES = ("CONTAINS", "DEPENDS_ON", "PROVENANCE", "GATED_BY", "USES")
CAUSAL_PREDICATES = ("CONTROLS", "OWNS", "FINANCES", "EXECUTES_C2")
WRITE_KEYWORDS = (
    "CREATE", "MERGE", "SET", "DELETE", "REMOVE", "DROP", "DETACH",
    "FOREACH", "GRANT", "REVOKE", "DENY",
)


def load_module(name, path):
    """Load a Python module from a file path (no package import needed)."""
    spec = importlib.util.spec_from_file_location(name, str(path))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class CypherFileTests(unittest.TestCase):
    """(a)-(c): the Cypher migration file itself."""

    def setUp(self):
        self.text = CYPHER_PATH.read_text(encoding="utf-8")

    def test_all_node_labels_present(self):
        """(a) All 7 node labels appear as MERGE targets."""
        for label in NODE_LABELS:
            with self.subTest(label=label):
                self.assertRegex(
                    self.text, r"MERGE\s*\([^)]*:" + label + r"\b",
                    "node label %s not found as a MERGE target" % label,
                )

    def test_all_edge_types_present(self):
        """(a) All 5 edge types appear as relationship types."""
        for edge in EDGE_TYPES:
            with self.subTest(edge=edge):
                self.assertIn(
                    "[:" + edge + "]", self.text,
                    "edge type %s not found" % edge,
                )

    def test_no_causal_predicates(self):
        """(b) No prohibited causal predicate appears as a relationship type
        (PC-001 fail-closed; agents.md §8.1 Gate C2)."""
        for pred in CAUSAL_PREDICATES:
            with self.subTest(predicate=pred):
                self.assertNotRegex(
                    self.text, r"\[:\s*" + pred + r"\s*\]",
                    "causal predicate %s appears as a relationship type" % pred,
                )
        # The file does not name the prohibited predicates at all, so even
        # a plain grep for them is clean.
        for pred in CAUSAL_PREDICATES:
            with self.subTest(predicate=pred):
                self.assertNotIn(
                    pred, self.text.upper(),
                    "causal predicate %s appears in the Cypher file" % pred,
                )

    def test_all_node_creation_uses_merge(self):
        """(c) No bare CREATE for nodes; CREATE appears only as schema DDL
        (CREATE CONSTRAINT / CREATE INDEX)."""
        for match in re.finditer(r"(?m)^\s*CREATE\b", self.text):
            line = self.text[match.start():self.text.find("\n", match.start())]
            self.assertRegex(
                line, r"^\s*CREATE\s+(CONSTRAINT|INDEX)\b",
                "bare CREATE (not CONSTRAINT/INDEX) on line: %r" % line.strip(),
            )

    def test_file_node_count(self):
        """The migration populates all 66 app files @ 9a62a86."""
        count = len(re.findall(r"MERGE\s*\(f:File\s*\{path:", self.text))
        self.assertEqual(count, 66, "expected 66 File MERGE statements, got %d" % count)

    def test_gate_node_count_and_manual(self):
        """18 Gate nodes; D2 and E3 are MANUAL, the other 16 PASS."""
        self.assertEqual(
            len(re.findall(r"MERGE\s*\(g:Gate\s*\{id:", self.text)), 18
        )
        manual = re.findall(r"MERGE\s*\(g:Gate\s*\{id:\s*'(\w+)'\}\)\s*ON CREATE SET[^;]*status\s*=\s*'MANUAL'", self.text)
        self.assertEqual(sorted(manual), ["D2", "E3"])


class RunnerTests(unittest.TestCase):
    """(d)-(e): the migration runner (tools/neo4j_migrate.py)."""

    def test_dry_run_prints_statements_without_importing_neo4j(self):
        """(d) --dry-run prints the statements, exits 0, and does not
        import the neo4j package (it is not installed here; a top-level
        import would fail)."""
        # In-process: importing the runner module must not import neo4j.
        if "neo4j" in sys.modules:
            del sys.modules["neo4j"]
        runner = load_module("neo4j_migrate", RUNNER_PATH)
        self.assertNotIn("neo4j", sys.modules)
        # Subprocess: --dry-run exits 0 and prints statements.
        proc = subprocess.run(
            [sys.executable, str(RUNNER_PATH), "--dry-run", "--cypher", str(CYPHER_PATH)],
            capture_output=True, text=True, timeout=60,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertIn("dry-run:", proc.stdout)
        self.assertIn("MERGE (r:Repository", proc.stdout)
        self.assertIn("CREATE CONSTRAINT repository_name_unique", proc.stdout)
        self.assertIn("Nothing was executed", proc.stdout)

    def test_check_mode_passes(self):
        """--check validates the Cypher statically (no connection)."""
        runner = load_module("neo4j_migrate", RUNNER_PATH)
        text = runner.read_cypher(str(CYPHER_PATH))
        statements, errors = runner.check_cypher(text)
        self.assertEqual(errors, [])
        self.assertGreater(len(statements), 100)

    def test_apply_without_confirm_refuses(self):
        """(e) --apply without --confirm refuses (non-zero exit) and
        connects to nothing."""
        proc = subprocess.run(
            [sys.executable, str(RUNNER_PATH), "--apply", "--cypher", str(CYPHER_PATH)],
            capture_output=True, text=True, timeout=60,
            env={**os.environ, "NEO4J_PASSWORD": "does-not-matter"},
        )
        self.assertNotEqual(proc.returncode, 0)
        self.assertIn("REFUSED", proc.stderr)
        self.assertIn("--confirm", proc.stderr)
        # Refusal happens before any driver import/connection: no
        # connection error and no "apply:" execution log.
        self.assertNotIn("apply: [", proc.stdout)
        self.assertNotIn("apply: [", proc.stderr)

    def test_apply_without_confirm_refuses_in_process(self):
        """Same refusal via the in-process entry point (no subprocess)."""
        runner = load_module("neo4j_migrate", RUNNER_PATH)
        rc = runner.main([
            "--apply", "--cypher", str(CYPHER_PATH),
        ])
        self.assertNotEqual(rc, 0)


class QueryModuleTests(unittest.TestCase):
    """(f)-(g): the read-only query module (museintelligence/neo4j_query.py)."""

    def setUp(self):
        self.query_mod = load_module("neo4j_query", QUERY_PATH)

    def test_rejects_each_write_keyword(self):
        """(f) Every write keyword raises ValueError (whole word,
        case-insensitive)."""
        for keyword in WRITE_KEYWORDS:
            for variant in (keyword, keyword.lower(), keyword.capitalize()):
                query = "MATCH (n) RETURN n %s (x:File) RETURN x" % variant \
                    if variant not in ("SET", "REMOVE") else \
                    "MATCH (n) %s n.x = 1 RETURN n" % variant
                with self.subTest(keyword=variant):
                    with self.assertRaises(ValueError):
                        self.query_mod.validate_read_only(query)

    def test_rejects_call_apoc_and_call_subquery(self):
        """(f) CALL apoc.* and CALL { ... } are rejected."""
        with self.assertRaises(ValueError):
            self.query_mod.validate_read_only("CALL apoc.meta.schema() YIELD value RETURN value")
        with self.assertRaises(ValueError):
            self.query_mod.validate_read_only("CALL { MATCH (n) RETURN n } RETURN n")

    def test_rejects_empty_query(self):
        """(f) An empty query is rejected."""
        with self.assertRaises(ValueError):
            self.query_mod.validate_read_only("")
        with self.assertRaises(ValueError):
            self.query_mod.validate_read_only("   ")

    def test_allows_read_only_match(self):
        """A plain read-only MATCH passes validation."""
        query = "MATCH (f:File)-[:CONTAINS]->(m:Module) RETURN f, m"
        self.assertEqual(self.query_mod.validate_read_only(query), query)

    def test_allows_property_names_containing_keywords(self):
        """Whole-word matching: a property named e.g. created_at does not
        trip the CREATE check."""
        query = "MATCH (f:File) WHERE f.created_at > 0 RETURN f"
        self.assertEqual(self.query_mod.validate_read_only(query), query)

    def test_query_subgraph_with_mock_driver(self):
        """(g) A valid read-only MATCH runs against a mock driver (no
        connection) and returns sorted (nodes, edges, svg)."""
        records = [
            {
                "node": {"id": "f2", "labels": ["File"], "properties": {"path": "README.md"}},
                "rel": {"type": "CONTAINS", "start": "m1", "end": "f2"},
            },
            {
                "node": {"id": "f1", "labels": ["File"], "properties": {"path": "AGENTS.md"}},
                "rel": {"type": "CONTAINS", "start": "m1", "end": "f1"},
            },
            {
                "node": {"id": "m1", "labels": ["Module"], "properties": {"name": "root"}},
            },
        ]

        class FakeResult:
            def __init__(self, rows):
                self._rows = rows

            def __iter__(self):
                return iter(self._rows)

        class FakeSession:
            def __init__(self, driver):
                self.driver = driver

            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def run(self, query, params=None):
                self.driver.ran.append((query, params))
                return FakeResult(records)

        class FakeDriver:
            def __init__(self):
                self.ran = []
                self.session_kwargs = None

            def session(self, **kwargs):
                self.session_kwargs = kwargs
                return FakeSession(self)

        driver = FakeDriver()
        nodes, edges, svg = self.query_mod.query_subgraph(
            driver,
            "MATCH (m:Module)-[r:CONTAINS]->(f:File) RETURN m AS node, r AS rel, f AS node",
        )
        # Session opened READ-only.
        self.assertEqual(driver.session_kwargs.get("default_access_mode"), "READ")
        # Nodes sorted by id, deduplicated.
        self.assertEqual([n["id"] for n in nodes], ["f1", "f2", "m1"])
        # Edges present and sorted.
        self.assertEqual(len(edges), 2)
        self.assertTrue(all(e["type"] == "CONTAINS" for e in edges))
        # SVG is deterministic and carries the navigation-suitability marker.
        self.assertIn("<svg", svg)
        self.assertIn('navigation_suitability="0"', svg)
        self.assertNotIn("2026", svg)  # no timestamps
        # Deterministic: rendering the same graph twice gives identical bytes.
        svg2 = self.query_mod.render_svg(nodes, edges)
        self.assertEqual(svg, svg2)

    def test_query_subgraph_rejects_write_via_driver(self):
        """(f) query_subgraph itself rejects a write before touching the driver."""
        class ExplodingDriver:
            def session(self, **kwargs):
                raise AssertionError("driver.session must not be called for a write query")

        with self.assertRaises(ValueError):
            self.query_mod.query_subgraph(
                ExplodingDriver(), "MATCH (n) DETACH DELETE n"
            )


if __name__ == "__main__":
    unittest.main()
