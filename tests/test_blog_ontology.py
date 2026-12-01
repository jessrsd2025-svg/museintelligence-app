#!/usr/bin/env python3
"""Tests for the MuseIntelligence blog-ontology Neo4j migration.

Stdlib unittest only (pytest is NOT installed). No ``neo4j`` package,
no live Neo4j server, no network. The tests validate the generated
Cypher text (``neo4j/migrate_blog_ontology.cypher``) against the
library snapshot (``museintelligence-library``) and the repo-map
migration (``neo4j/migrate_repository_map.cypher``), and validate the
generator's determinism and the runner's --check.

The runner used here is the STAGED copy in tools/neo4j_migrate.py:
the shared runner plus the count_outside_strings fix (the original
runner false-positives on post titles containing an unmatched bracket
inside a string literal). See tools/neo4j_migrate.py and
docs/blog-ontology.md. The runner's flag for selecting a migration
file is --cypher (the task brief's "--file" is a misnomer; the
runner has no --file flag).

Run from the blog-ontology staging directory:
  python3 -m unittest discover -s tests -v
"""

import hashlib
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

STAGING_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTES_DIR = os.path.dirname(STAGING_ROOT)
# The library snapshot is a separate repo (jessrsd2025-svg /
# museintelligence-library). In CI it is cloned to a temp dir and its
# path passed via MUSEINTELLIGENCE_LIBRARY (see .github/workflows/
# gates.yml); locally it may sit beside the app repo as before.
LIBRARY_ENV = os.environ.get("MUSEINTELLIGENCE_LIBRARY")
CYPHER_PATH = os.path.join(STAGING_ROOT, "neo4j", "migrate_blog_ontology.cypher")
GENERATOR_PATH = os.path.join(STAGING_ROOT, "tools", "build_blog_ontology.py")
RUNNER_PATH = os.path.join(STAGING_ROOT, "tools", "neo4j_migrate.py")
LIBRARY_ROOT = LIBRARY_ENV or os.path.join(
    NOTES_DIR, "museintelligence-library"
)
# The repo-map Cypher lives in THIS repo (neo4j/), not in a sibling
# staging dir — the old path only existed on the build VM, which is
# why the gates run on 17cc396 failed in CI with FileNotFoundError.
REPO_MAP_CYPHER_PATH = os.path.join(
    STAGING_ROOT, "neo4j", "migrate_repository_map.cypher"
)

# Expected counts for THIS snapshot (library @ e274753, 580 posts,
# retrieval 2026-11-27T16:42:05Z). Regenerate the migration (and update
# these) after a library re-scrape.
EXPECTED_POST_COUNT = 580
EXPECTED_LINKS_TO = 509
EXPECTED_REFERENCES = 2
EXPECTED_STATEMENTS = 3 + 1 + 580 + 580 + 509 + 2  # DDL + Blog + Post + CONTAINS + LINKS_TO + REFERENCES

CAUSAL_PREDICATES = ("CONTROLS", "OWNS", "FINANCES", "EXECUTES_C2")


def load_runner():
    """Load the staged runner module (no neo4j import on this path)."""
    spec = importlib.util.spec_from_file_location(
        "blog_ontology_neo4j_migrate", RUNNER_PATH
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load_generator():
    """Load the generator module (for its pure helpers)."""
    spec = importlib.util.spec_from_file_location(
        "blog_ontology_build", GENERATOR_PATH
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class BlogOntologyTestBase(unittest.TestCase):
    """Shared fixtures: Cypher text, parsed statements, library index."""

    @classmethod
    def setUpClass(cls):
        with open(CYPHER_PATH, "r", encoding="utf-8") as handle:
            cls.cypher_text = handle.read()
        cls.runner = load_runner()
        cls.generator = load_generator()
        cls.statements, cls.errors = cls.runner.check_cypher(cls.cypher_text)
        with open(os.path.join(LIBRARY_ROOT, "index.json"), "r", encoding="utf-8") as handle:
            cls.index = json.load(handle)
        cls.post_ids = set(
            int(e["source_id"].split("-")[-1]) for e in cls.index
        )
        with open(REPO_MAP_CYPHER_PATH, "r", encoding="utf-8") as handle:
            cls.repo_map_text = handle.read()
        cls.repo_file_paths = set(
            m.group(1).replace("''", "'")
            for m in re.finditer(
                r"MERGE \(f:File \{path: '((?:[^']|'')+)'\}\)", cls.repo_map_text
            )
        )


class TestStatementCount(BlogOntologyTestBase):
    def test_check_has_no_errors(self):
        self.assertEqual(
            self.errors, [], "runner --check errors: %r" % (self.errors,)
        )

    def test_statement_count(self):
        self.assertEqual(
            len(self.statements),
            EXPECTED_STATEMENTS,
            "expected %d statements (3 DDL + 1 Blog + %d Post + %d CONTAINS"
            " + %d LINKS_TO + %d REFERENCES), got %d"
            % (
                EXPECTED_STATEMENTS,
                EXPECTED_POST_COUNT,
                EXPECTED_POST_COUNT,
                EXPECTED_LINKS_TO,
                EXPECTED_REFERENCES,
                len(self.statements),
            ),
        )

    def test_statement_count_matches_components(self):
        ddl = [s for s in self.statements if s.startswith("CREATE ")]
        blog = [s for s in self.statements if s.startswith("MERGE (b:Blog")]
        posts = [s for s in self.statements if s.startswith("MERGE (p:Post")]
        contains = [s for s in self.statements if "[:CONTAINS]" in s]
        links_to = [s for s in self.statements if "[:LINKS_TO]" in s]
        references = [s for s in self.statements if "[:REFERENCES]" in s]
        self.assertEqual(len(ddl), 3)
        self.assertEqual(len(blog), 1)
        self.assertEqual(len(posts), EXPECTED_POST_COUNT)
        self.assertEqual(len(contains), EXPECTED_POST_COUNT)
        self.assertEqual(len(links_to), EXPECTED_LINKS_TO)
        self.assertEqual(len(references), EXPECTED_REFERENCES)
        self.assertEqual(
            len(ddl) + len(blog) + len(posts) + len(contains)
            + len(links_to) + len(references),
            len(self.statements),
        )


class TestNodes(BlogOntologyTestBase):
    def test_exactly_one_blog_node(self):
        blog_stmts = [
            s for s in self.statements if s.startswith("MERGE (b:Blog")
        ]
        self.assertEqual(len(blog_stmts), 1)

    def test_blog_node_properties(self):
        stmt = next(
            s for s in self.statements if s.startswith("MERGE (b:Blog")
        )
        # The Blog name contains a quote; in Cypher it is doubled.
        self.assertIn("MERGE (b:Blog {name: 'jessrsd''s Blog'})", stmt)
        self.assertIn(
            "b.url = 'https://jessrsdincyahoocom.wordpress.com'", stmt
        )
        self.assertIn("b.source = 'jessrsd_blogs'", stmt)
        self.assertIn("b.post_count = 580", stmt)
        self.assertIn("b.retrieval_timestamp = '2026-11-27T16:42:05Z'", stmt)

    def test_exactly_580_post_nodes(self):
        post_stmts = [
            s for s in self.statements if s.startswith("MERGE (p:Post")
        ]
        self.assertEqual(len(post_stmts), EXPECTED_POST_COUNT)

    def test_post_ids_match_index(self):
        found = set()
        for stmt in self.statements:
            match = re.match(r"MERGE \(p:Post \{post_id: (\d+)\}\)", stmt)
            if match:
                found.add(int(match.group(1)))
        self.assertEqual(found, self.post_ids)
        self.assertEqual(len(found), EXPECTED_POST_COUNT)

    def test_post_nodes_sorted_by_post_id(self):
        ids = [
            int(re.match(r"MERGE \(p:Post \{post_id: (\d+)\}\)", s).group(1))
            for s in self.statements
            if s.startswith("MERGE (p:Post")
        ]
        self.assertEqual(ids, sorted(ids))

    def test_every_post_has_all_properties(self):
        required = (
            "p.source_id = ",
            "p.title = ",
            "p.slug = ",
            "p.date = ",
            "p.url = ",
            "p.path = ",
            "p.content_sha = ",
            "p.retrieval_timestamp = ",
        )
        for stmt in self.statements:
            if stmt.startswith("MERGE (p:Post"):
                for prop in required:
                    self.assertIn(
                        prop, stmt, "missing %r in %s" % (prop, stmt[:60])
                    )

    def test_constraints_present(self):
        self.assertIn(
            "CREATE CONSTRAINT post_post_id_unique IF NOT EXISTS",
            self.cypher_text,
        )
        self.assertIn(
            "CREATE CONSTRAINT post_source_id_unique IF NOT EXISTS",
            self.cypher_text,
        )
        self.assertIn(
            "CREATE INDEX post_date_index IF NOT EXISTS",
            self.cypher_text,
        )
        self.assertIn("FOR (p:Post) REQUIRE p.post_id IS UNIQUE", self.cypher_text)
        self.assertIn(
            "FOR (p:Post) REQUIRE p.source_id IS UNIQUE", self.cypher_text
        )
        self.assertIn("FOR (p:Post) ON (p.date)", self.cypher_text)


class TestEdges(BlogOntologyTestBase):
    def _edge_pairs(self, rel_type):
        pairs = []
        pattern = re.compile(
            r"MATCH \(a:Post \{post_id: (\d+)\}\), "
            r"\(b:Post \{post_id: (\d+)\}\) MERGE \(a\)-\[:"
            + rel_type
            + r"\]->\(b\)"
        )
        for stmt in self.statements:
            match = pattern.match(stmt)
            if match:
                pairs.append((int(match.group(1)), int(match.group(2))))
        return pairs

    def test_contains_edges(self):
        contains = [
            s for s in self.statements if "[:CONTAINS]" in s
        ]
        self.assertEqual(len(contains), EXPECTED_POST_COUNT)
        for stmt in contains:
            match = re.match(
                r"MATCH \(b:Blog \{name: 'jessrsd''s Blog'\}\), "
                r"\(p:Post \{post_id: (\d+)\}\) MERGE \(b\)-\[:CONTAINS\]->\(p\)",
                stmt,
            )
            self.assertIsNotNone(match, "malformed CONTAINS: %s" % stmt[:80])
            self.assertIn(int(match.group(1)), self.post_ids)

    def test_links_to_targets_exist(self):
        pairs = self._edge_pairs("LINKS_TO")
        self.assertEqual(len(pairs), EXPECTED_LINKS_TO)
        self.assertEqual(len(set(pairs)), len(pairs), "duplicate LINKS_TO edge")
        for src, dst in pairs:
            self.assertIn(src, self.post_ids, "LINKS_TO source %d not in snapshot" % src)
            self.assertIn(dst, self.post_ids, "LINKS_TO target %d not in snapshot" % dst)
            self.assertNotEqual(src, dst, "self-link LINKS_TO %d -> %d" % (src, dst))
        self.assertEqual(pairs, sorted(pairs), "LINKS_TO edges not sorted")

    def test_references_files_exist(self):
        pattern = re.compile(
            r"MATCH \(p:Post \{post_id: (\d+)\}\), "
            r"\(f:File \{path: '((?:[^']|'')+)'\}\) MERGE \(p\)-\[:REFERENCES\]->\(f\)"
        )
        refs = []
        for stmt in self.statements:
            match = pattern.match(stmt)
            if match:
                refs.append(
                    (int(match.group(1)), match.group(2).replace("''", "'"))
                )
        self.assertEqual(len(refs), EXPECTED_REFERENCES)
        self.assertEqual(len(set(refs)), len(refs), "duplicate REFERENCES edge")
        for post_id, path in refs:
            self.assertIn(post_id, self.post_ids)
            self.assertIn(
                path,
                self.repo_file_paths,
                "REFERENCES path %r is not one of the 66 repo-map File nodes"
                % path,
            )
        self.assertEqual(refs, sorted(refs), "REFERENCES edges not sorted")

    def test_expected_references(self):
        # The two REFERENCES edges this snapshot produces (both posts
        # link to the doc they announce). If a re-scrape changes them,
        # update this test with the regenerated counts.
        pattern = re.compile(
            r"MATCH \(p:Post \{post_id: (\d+)\}\), "
            r"\(f:File \{path: '((?:[^']|'')+)'\}\) MERGE \(p\)-\[:REFERENCES\]->\(f\)"
        )
        refs = set()
        for stmt in self.statements:
            match = pattern.match(stmt)
            if match:
                refs.add(
                    (int(match.group(1)), match.group(2).replace("''", "'"))
                )
        self.assertEqual(
            refs,
            {
                (18296, "docs/langchain_deep_agents_subagents.md"),
                (18313, "docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md"),
            },
        )


class TestGovernance(BlogOntologyTestBase):
    def test_merge_only(self):
        # No CREATE except the 3 DDL statements; no DELETE anywhere.
        for stmt in self.statements:
            first = stmt.split(None, 1)[0].upper()
            if first == "CREATE":
                self.assertTrue(
                    stmt.startswith("CREATE CONSTRAINT")
                    or stmt.startswith("CREATE INDEX"),
                    "unexpected CREATE statement: %s" % stmt[:80],
                )
            self.assertNotEqual(first, "DELETE", "DELETE statement found")
        self.assertNotIn("DELETE", self.cypher_text)

    def test_no_load_csv(self):
        self.assertNotIn("LOAD CSV", self.cypher_text)

    def test_set_only_in_on_create_set(self):
        # Every SET must be part of "ON CREATE SET" (no bare SET).
        for match in re.finditer(r"\bSET\b", self.cypher_text):
            context = self.cypher_text[max(0, match.start() - 10):match.start()]
            self.assertTrue(
                context.endswith("ON CREATE "),
                "bare SET outside ON CREATE SET at offset %d" % match.start(),
            )

    def test_no_causal_predicates_as_relationship_types(self):
        for predicate in CAUSAL_PREDICATES:
            self.assertNotRegex(
                self.cypher_text,
                r"\[:%s\]" % predicate,
                "prohibited causal predicate %s appears as a relationship type"
                % predicate,
            )

    def test_only_three_relationship_types(self):
        types = set(re.findall(r"-\[:([A-Z_0-9]+)\]->", self.cypher_text))
        self.assertEqual(types, {"CONTAINS", "LINKS_TO", "REFERENCES"})

    def test_no_verbatim_causal_predicate_words_in_relationship_names(self):
        # The relationship types are the only relationship names in the
        # file; the check above already pins them. This also guards the
        # header/comments against naming a causal predicate as a type.
        for predicate in CAUSAL_PREDICATES:
            self.assertNotRegex(
                self.cypher_text,
                r"\[:%s\]" % predicate,
            )


class TestContentSha(BlogOntologyTestBase):
    def test_every_post_sha_matches_file_bytes(self):
        # All 580: cheap (13.5 MB total) and it is the whole point of
        # content_sha — a digest must be verifiable, never invented.
        sha_by_id = {}
        for stmt in self.statements:
            if not stmt.startswith("MERGE (p:Post"):
                continue
            post_id = int(
                re.match(r"MERGE \(p:Post \{post_id: (\d+)\}\)", stmt).group(1)
            )
            match = re.search(r"p\.content_sha = '([0-9a-f]{64})'", stmt)
            self.assertIsNotNone(match, "no content_sha in post %d" % post_id)
            sha_by_id[post_id] = match.group(1)
        self.assertEqual(len(sha_by_id), EXPECTED_POST_COUNT)
        for entry in self.index:
            post_id = int(entry["source_id"].split("-")[-1])
            path = os.path.join(LIBRARY_ROOT, entry["path"])
            with open(path, "rb") as handle:
                actual = hashlib.sha256(handle.read()).hexdigest()
            self.assertEqual(
                sha_by_id[post_id],
                actual,
                "content_sha mismatch for post %d (%s)" % (post_id, entry["path"]),
            )

    def test_titles_reproduced_verbatim(self):
        # Spot-check: every index title appears verbatim (Cypher-escaped)
        # in its Post node. The generator must not strip or alter titles.
        for entry in self.index:
            post_id = int(entry["source_id"].split("-")[-1])
            escaped = self.generator.cypher_str(entry["title"])
            self.assertIn(
                "p.title = %s" % escaped,
                self.cypher_text,
                "title for post %d not reproduced verbatim" % post_id,
            )


class TestGeneratorDeterminism(unittest.TestCase):
    def test_regeneration_is_byte_identical(self):
        with tempfile.TemporaryDirectory() as tmp:
            out1 = os.path.join(tmp, "run1.cypher")
            out2 = os.path.join(tmp, "run2.cypher")
            for out in (out1, out2):
                result = subprocess.run(
                    [sys.executable, GENERATOR_PATH, "--output", out],
                    capture_output=True,
                    text=True,
                )
                self.assertEqual(
                    result.returncode, 0, "generator failed: %s" % result.stderr
                )
            with open(out1, "rb") as handle:
                digest1 = hashlib.sha256(handle.read()).hexdigest()
            with open(out2, "rb") as handle:
                digest2 = hashlib.sha256(handle.read()).hexdigest()
            self.assertEqual(digest1, digest2, "generator is not deterministic")
            with open(CYPHER_PATH, "rb") as handle:
                staged = hashlib.sha256(handle.read()).hexdigest()
            self.assertEqual(
                digest1,
                staged,
                "staged Cypher does not match a fresh generator run",
            )


class TestRunnerCheck(unittest.TestCase):
    def test_runner_check_succeeds(self):
        # The runner's flag is --cypher (there is no --file flag).
        result = subprocess.run(
            [
                sys.executable,
                RUNNER_PATH,
                "--check",
                "--cypher",
                CYPHER_PATH,
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(
            result.returncode, 0, "runner --check failed: %s" % result.stderr
        )
        self.assertIn(
            "check: %d statements" % EXPECTED_STATEMENTS, result.stdout
        )
        self.assertIn("check: OK", result.stdout)

    def test_runner_dry_run_lists_all_statements(self):
        result = subprocess.run(
            [
                sys.executable,
                RUNNER_PATH,
                "--dry-run",
                "--cypher",
                CYPHER_PATH,
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(
            result.returncode, 0, "runner --dry-run failed: %s" % result.stderr
        )
        self.assertIn(
            "(%d statements; no connection, no neo4j import)"
            % EXPECTED_STATEMENTS,
            result.stdout,
        )

    def test_runner_apply_without_confirm_refuses(self):
        result = subprocess.run(
            [
                sys.executable,
                RUNNER_PATH,
                "--apply",
                "--cypher",
                CYPHER_PATH,
            ],
            capture_output=True,
            text=True,
        )
        self.assertEqual(result.returncode, 1)
        self.assertIn("REFUSED", result.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
