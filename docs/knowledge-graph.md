# Knowledge Graph Layer (Layer 3)

Built 2026-12-08 to the converged design Revision 2
(`~/workspace/notes/knowledge-graph-design-2026-12-08.md`; Gemini 4
Hydrogen review folded in). Staged locally only — not pushed, never run
against a live Neo4j. Static validation only.

## Model

Five EntryPoints — `entry:library` (non-post docs only),
`entry:readingroom`, `entry:defi-tracker`, `entry:live-feed`,
`entry:claims-evidence`. No Gates/Market/OBSERVE/Renderings/Quarantine
entry points. Dated tracker runs and the Live Feed are `Snapshot`
nodes carrying date + sha256 of source bytes; provenance lives on the
Snapshot, never overwritten on the singleton EntryPoint.

`Keyword` nodes are derived deterministically (titles, H1/H2 headings,
keyphrase terms, feed/tracker terms, Claim/Source text — body text is
never parsed) and kept iff in a converged Keyphrase or the versioned
alias table, or in ≥2 distinct documents after content_sha dedup.
`Keyphrase` nodes exist only for the 12 Dec 3 seeds + Dec 4–7 daily
converged keyphrases; pre-Dec 4 posts emit MENTIONS only.

Edges are allowlist-only: HAS_KEYWORD, HAS_SNAPSHOT, HAS_KEYPHRASE,
CONTAINS_TERM, MENTIONS, CONTAINS, PRODUCES, USES_TOOL. Generator and
tests fail closed on any other predicate (PC-001 four and other causal
predicates included; causal verbs are also stopworded so they never
become Keyword nodes). Quarantined material emits zero keyword
nodes/edges. Static lint covers prohibited causal phrasing and the
ML-KEM transport-only constraint. Labels: Snapshot SOURCE_REPORTED;
EntryPoint/Keyword/Keyphrase GENERATED_ANALYSIS, confidence_weight
0.0, graph_mutation_authorized false, human_review_required true.
Nothing assigns VERIFIED_FACT.

Delta discipline: the 11 posts after the 580-post snapshot are emitted
as full Post nodes (title, date, URL, content_sha from the local wp
record, Blog CONTAINS) — no stubs, no silent skips. Post 18438 is
excluded explicitly (trashed; MarketCall folded into 18442). The 4
non-post Library markdowns are emitted as delta File nodes under
`museintelligence-library/` paths (distinct from Layer 1 app-repo File
paths). Library post-mirrors resolve to Post nodes and never
double-count.

## Verified counts (generator report, 2026-12-08)

Nodes: EntryPoint 5, Snapshot 8 (tracker Dec 2–8 + live-feed Dec 7),
Keyphrase 16 (12 seed + 4 daily), Keyword 1,045, Post(delta) 11,
File(delta) 4. Posts total 591.

Edges: HAS_KEYWORD 1,328, MENTIONS 4,997, CONTAINS_TERM 146,
CONTAINS 26, PRODUCES 15, HAS_SNAPSHOT 8, HAS_KEYPHRASE 4,
USES_TOOL 3.

Keywords: kept 1,045 (both rules 77; keyphrase/alias only 61;
doc_freq≥2 only 907); dropped doc_freq==1 outside keyphrases 1,358.
Skipped with reason: post 18438 (trashed/folded) — the only skip.

Cypher: 1,551,480 bytes, SHA-256
`6463bca55e4739f9bad0c33a7e74c33db609c39c1df536a3c21a858f52a74d58`.
Re-running the generator on unchanged inputs is byte-identical
(verified). Tests: 11/11 passing (`tests/test_knowledge_graph.py`;
idempotence test skips in repo-only/CI checkouts without generator
inputs). Committed Cypher is the 2026-12-08 snapshot; regenerate
to refresh as tracker/feed/post inputs grow.

## Inputs and workarounds (stated plainly)

- Library non-post docs: only 4 markdowns exist outside `library/` in
  the provided library tree (AGENTS.md, COLLABORATION.md,
  MODEL_CONTEXT_PROTOCOL.md, README.md); the app repo's 22 markdowns
  were not among the provided local inputs, so entry:library covers
  those 4.
- Tracker snapshots derive terms from section headings only; Live Feed
  snapshot derives from group titles + item terms (design source #4).
- Delta Post content_sha is the SHA-256 of the local wp-JSON record
  bytes (the local source record), per design §4.

## Run

```
python3 tools/build_knowledge_graph.py            # regenerate + counts report
python3 -m unittest tests.test_knowledge_graph -v # static validation
```

Push and any live `--apply` require Jesse's approval (existing runner
`tools/neo4j_migrate.py`, dry-run default).
