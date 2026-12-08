#!/usr/bin/env python3
"""Static validation for the knowledge-graph Layer 3 migration.

No live Neo4j. Parses the generated Cypher and enforces the converged
Revision 2 contract: five EntryPoints, edge allowlist (fail closed on
any other predicate), quarantine isolation, causal/ML-KEM lint,
labels, delta Post completeness, no orphan Keywords, idempotence.
"""
import hashlib, os, re, subprocess, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CYPHER = os.path.join(ROOT, "neo4j", "migrate_knowledge_graph.cypher")
GEN = os.path.join(ROOT, "tools", "build_knowledge_graph.py")
ALLOWLIST = {"HAS_KEYWORD","HAS_SNAPSHOT","HAS_KEYPHRASE","CONTAINS_TERM",
             "MENTIONS","CONTAINS","PRODUCES","USES_TOOL"}
PROHIBITED = {"CONTROLS","OWNS","FINANCES","EXECUTES_C2","CAUSES","ENABLES",
              "SECURES","FUNDS","DIRECTS","RELATED_TO","LINKS_TO","REFERENCES"}

class KnowledgeGraphTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.text = open(CYPHER, encoding="utf-8").read()
        cls.lines = [l for l in cls.text.splitlines() if l and not l.startswith("/*") and not l.startswith(" ")]

    def test_ddl_first_and_merge_only(self):
        self.assertTrue(all(l.startswith("CREATE CONSTRAINT") for l in self.lines[:4]))
        self.assertEqual(len([l for l in self.lines if l.startswith("CREATE CONSTRAINT")]), 4)
        self.assertNotIn("CREATE (", self.text.replace("ON CREATE SET", ""))

    def test_five_entrypoints_only(self):
        ids = re.findall(r"MERGE \(e:EntryPoint \{id: '([^']+)'\}\)", self.text)
        self.assertEqual(sorted(ids), ["entry:claims-evidence","entry:defi-tracker",
            "entry:library","entry:live-feed","entry:readingroom"])

    def test_edge_allowlist_fail_closed(self):
        types = set(re.findall(r"-\[(?:r)?:([A-Z_0-9]+)\]->", self.text))
        self.assertTrue(types <= ALLOWLIST, types - ALLOWLIST)
        self.assertFalse(types & PROHIBITED)

    def test_quarantine_isolation(self):
        self.assertNotIn("entry:quarantine", self.text)
        self.assertNotIn("Quarantine", self.text)
        for line in self.lines:
            if "quarantine" in line.lower() and ("MENTIONS" in line or "HAS_KEYWORD" in line):
                # the Keyword 'quarantine' itself may be mentioned; no
                # quarantined source document may emit keyword edges
                self.assertNotIn("source_doc='quarantine", line)

    def test_labels_and_no_verified_fact(self):
        self.assertNotIn("VERIFIED_FACT", self.text)
        for label in ("EntryPoint","Keyword","Keyphrase"):
            for line in self.lines:
                if line.startswith("MERGE") and (f":{label} " in line or f":{label} {{" in line):
                    self.assertIn("GENERATED_ANALYSIS", line)
                    self.assertIn("confidence_weight=0.0", line)
                    self.assertIn("graph_mutation_authorized=false", line)
                    self.assertIn("human_review_required=true", line)
        for line in self.lines:
            if ":Snapshot {" in line and line.startswith("MERGE"):
                self.assertIn("SOURCE_REPORTED", line)

    def test_causal_and_mlkem_lint(self):
        lint = re.compile(r"\b(controls|owns|finances|executes c2|causes|enables|secures|funds|directs)\b", re.I)
        for line in self.lines:
            if ":Keyphrase {" in line or ":Keyword {" in line:
                self.assertIsNone(lint.search(line), line[:160])
                self.assertIsNone(re.search(r"ml-kem[^']{0,80}secur\w+[^']{0,40}on-chain", line, re.I), line[:160])

    def test_keyphrases_seeds_plus_daily_only(self):
        ids = re.findall(r"MERGE \(kp:Keyphrase \{id: '([^']+)'\}\)", self.text)
        self.assertEqual(len(ids), 16)
        self.assertEqual(len([i for i in ids if i.startswith("keyphrase:seed:")]), 12)
        for d in ("2026-12-04","2026-12-05","2026-12-06","2026-12-07"):
            self.assertEqual(len([i for i in ids if i.startswith(f"keyphrase:{d}:")]), 1)
        self.assertEqual(self.text.count("-[:HAS_KEYPHRASE]->"), 4)

    def test_delta_posts_full_nodes(self):
        delta = [l for l in self.lines if "delta_layer3=true" in l and ":Post {" in l]
        self.assertEqual(len(delta), 11)
        for line in delta:
            for prop in ("title=","date=","url=","content_sha="):
                self.assertIn(prop, line)
        self.assertNotIn("post_id: 18438", self.text)  # trashed, folded

    def test_no_orphan_keywords(self):
        terms = set(re.findall(r"MERGE \(k:Keyword \{term: '((?:[^']|'')*)'\}\)", self.text))
        linked = set(re.findall(r"\(k:Keyword \{term: '((?:[^']|'')*)'\}\) MERGE", self.text))
        self.assertEqual(terms - linked, set())

    def test_snapshots_have_provenance(self):
        snaps = [l for l in self.lines if l.startswith("MERGE (s:Snapshot")]
        # Snapshot count grows daily with tracker/feed runs; the contract
        # is provenance on every Snapshot, not an exact count.
        self.assertGreaterEqual(len(snaps), 7)
        for line in snaps:
            self.assertRegex(line, r"s\.sha256='[0-9a-f]{64}'")
            self.assertRegex(line, r"s\.date='\d{4}-\d{2}-\d{2}'")

    def test_idempotence_byte_identical(self):
        home = os.path.expanduser("~")
        sentinels = [
            os.path.join(home, "workspace/notes/museintelligence-library"),
            os.path.join(home, "workspace/blog-pdfs-work"),
            os.path.join(home, "workspace/notes/jessrsd-blog-gemini-conversations-keyphrases.md"),
        ]
        if not all(os.path.exists(p) for p in sentinels):
            self.skipTest("generator inputs not present (CI/repo-only checkout); "
                          "idempotence verified in the build workspace")
        with tempfile.TemporaryDirectory() as td:
            out1 = os.path.join(td, "out1.cypher")
            out2 = os.path.join(td, "out2.cypher")
            subprocess.run([sys.executable, GEN, "--output", out1],
                           check=True, capture_output=True)
            subprocess.run([sys.executable, GEN, "--output", out2],
                           check=True, capture_output=True)
            h1 = hashlib.sha256(open(out1, "rb").read()).hexdigest()
            h2 = hashlib.sha256(open(out2, "rb").read()).hexdigest()
        self.assertEqual(h1, h2)

if __name__ == "__main__":
    unittest.main(verbosity=2)
