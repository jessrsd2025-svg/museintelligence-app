# Neo4j Cypher Migration — MuseIntelligence Blog Ontology (Phase 4)

## What it is

This directory stages the blog-ontology extension to the Phase 4
Neo4j migration for MuseIntelligence (AGENTS.md §17; agents.md §3.5
Neo4jContextMiddleware). It loads the jessrsd_blog ontology — the
580-post library snapshot @ commit `e274753` — into a Neo4j graph, so
the graph subagent can query the blog as a graph read-only and render
a deterministic SVG.

The blog ontology is the **connective tissue** (Jesse, 2026-11-28):
it is the shared RAG retrieval corpus, the Neo4j graph mapping, and
the MCP access context. This migration is the Neo4j half of that:
posts as nodes, their links as edges, grounded in the library
snapshot. It extends — it does not replace — the repository-map
migration (`neo4j/migrate_repository_map.cypher`, 66 app files, 255
statements); the two migrations together are the graph the
Neo4jContextMiddleware serves.

The migration is a **gated human action** (gate E3). It is a
parent/human-signed action, never a subagent action (agents.md §2.5).
The graph subagent may NEVER execute Neo4j write queries or Cypher
migrations; it queries this graph read-only through
`museintelligence/neo4j_query.py`.

**Status: statically validated only.** The Cypher in
`neo4j/migrate_blog_ontology.cypher` has been checked by the runner's
`--check` mode (balanced statements, recognised keywords), by the
unit tests in `tests/test_blog_ontology.py` (26 pass), and by the
generator's own counts. It has **NOT** been executed against a live
Neo4j instance in this VM — there is no Neo4j server here and the
`neo4j` Python package is not installed. Execution requires a Neo4j
server and Jesse's approval as Human Supervisor (see "How to run"
below).

**Runner note (read this first).** The shared runner
(`tools/neo4j_migrate.py` in the app repo, @ c74c64b) has a bug:
its `--check` counts `(`, `[`, `{` inside string literals, which
false-positives on any post title containing an unmatched bracket —
32 statements in this migration. The staged copy in
`tools/neo4j_migrate.py` is the shared runner PLUS the fix
(`count_outside_strings`: brackets are counted only outside
single-quoted strings). The fix is backward-compatible: the
repo-map migration (255 statements) still passes `--check` with
the fixed runner, and the original runner still passes `--check`
on the repo-map migration. At push time the fixed copy should
replace `tools/neo4j_migrate.py` in the app repo (one-file change).
The original runner in `~/workspace/notes/neo4j-migration/` was
NOT modified. The runner's flag for selecting a migration file is
`--cypher` (there is no `--file` flag).

## Files

| Path | What it is |
| --- | --- |
| `neo4j/migrate_blog_ontology.cypher` | The migration: constraints + index, then idempotent MERGE statements (1,675 statements) |
| `tools/build_blog_ontology.py` | Stdlib generator: reads the library snapshot, writes the Cypher (deterministic, re-runnable) |
| `tools/neo4j_migrate.py` | Stdlib runner (shared runner + the string-literal bracket fix): `--check`, `--dry-run` (default), `--apply --confirm` |
| `tests/test_blog_ontology.py` | Stdlib unittest (no `neo4j` package, no live server); 26 tests |
| `docs/blog-ontology.md` | This document |
| `docs/blog-ontology-agents-md-section17-note.md` | Proposed addition to AGENTS.md §17 (the parent applies it at push time; NOT repo content) |

## Schema

### Node types (2)

| Label | Key properties | Count | Source |
| --- | --- | --- | --- |
| `Blog` | `name` (unique), `url`, `source`, `post_count`, `retrieval_timestamp` | 1 | jessrsd's Blog, https://jessrsdincyahoocom.wordpress.com (source `jessrsd_blogs`) |
| `Post` | `post_id` (int, unique), `source_id` (unique), `title`, `slug`, `date`, `url`, `path`, `content_sha`, `retrieval_timestamp` | 580 | library snapshot @ e274753 (index.json + library/<year>/<month>/*.md) |

Constraints (created first): unique constraints on `Post.post_id`
and `Post.source_id`. Index: on `Post.date`.

`post_id` is the integer in `source_id` (`SRC-WP-<id>`); `slug` is
the last path segment of the post URL; `date` is the post date as
recorded in index.json (`YYYY-MM-DDTHH:MM:SS`, no timezone suffix);
`path` is the library file path (`library/<year>/<month>/<id>-<slug>.md`);
`content_sha` is the SHA-256 of the actual library file bytes
(verifiable, never invented); `retrieval_timestamp` is the library
retrieval timestamp (`2026-11-27T16:42:05Z`, uniform across the
snapshot). Titles are reproduced verbatim from index.json — never
stripped or altered — including em dashes, unicode arrows, and
other non-ASCII characters (31 slugs and many titles contain
unicode; the Cypher file is UTF-8).

### Edge types (3)

| Type | From → To | Count | Rule |
| --- | --- | --- | --- |
| `CONTAINS` | Blog → Post | 580 | The blog contains every post in the snapshot |
| `LINKS_TO` | Post → Post | 509 | One edge per ordered pair, deduped and sorted by (source, target). Only internal post URLs that resolve to a post in the snapshot |
| `REFERENCES` | Post → File | 2 | Only app-repo blob links whose `<path>` matches one of the 66 File-node paths in the repo-map migration |

**No causal edges.** The four prohibited causal predicates (named in
governance/PC-001-amendment.md) never appear as relationship types in
this migration — PC-001 fail-closed (AGENTS.md §8; agents.md §6.3,
§8.1 Gate C2). The unit tests assert this.

### LINKS_TO — what was excluded

The generator parsed every post body (frontmatter excluded) for
internal post URLs
(`https://jessrsdincyahoocom.wordpress.com/YYYY/MM/DD/<slug>/`).
An edge is emitted only when the normalised URL (scheme ignored,
host lowercased, path percent-decoded, trailing slash stripped,
query/fragment dropped) matches a post in the 580-post snapshot.
Excluded, with counts:

| Excluded | Count | Why |
| --- | --- | --- |
| Self-links (a post linking to its own URL) | 59 occurrences, across 16 posts | A post does not link to itself |
| Internal post URLs matching no post in the snapshot | 4 unique URLs, 13 occurrences | Truncated, mangled, or pointing outside the snapshot (see below) |
| Media URLs (`wp-content/uploads`) | 1,019 occurrences | Images/attachments, not posts |

The 4 unresolvable internal post URLs (each counted, none silently
dropped):

| URL | Occurrences | Why it does not resolve |
| --- | --- | --- |
| `…/2026/09/03/arxiv-→-markdown-→-neo4j-→-hugging-face-→-readingroom🔗-convergence-blueprint/` | 6 | Mangled link: the real post (17790) has a much longer slug containing this text as a substring; the URL as written is a fragment of it |
| `…/2025/06/29/disrupting-malicious-uses-of-ai-june-2025-2/` | 4 | A `-2` duplicate slug: the base post (10921, slug without `-2`) exists, but the `-2` variant is not in the snapshot |
| `…/2025/04/21/unmanned_news-qandai-security-tools-red-teaming-vulnerability-assessment-web-securityopenrouter_qandair1-distill-llama-8b/` | 2 | An `/embed/` URL; no post dated 2025/04/21 exists in the snapshot — the target is outside it |
| `…/2026/06/13/unmanned_news-reading-room-libertas-red-variant-v-call-for-tools-polymarket-editionthe-polygon-as-jurisdiction-applied-to-prediction-markets-gemini-2-5/` | 1 | Truncated link: the full slug (post 16050) continues `-flash…`; the URL as written does not resolve |

### REFERENCES — why only 2

The blog rarely links to app-repo files by blob URL. The generator
found 4 app-repo blob-link occurrences in the 580 bodies (in 2
posts), yielding 2 unique edges:

| Post | File |
| --- | --- |
| 18296 (LangChain Deep Agents post) | `docs/langchain_deep_agents_subagents.md` |
| 18313 (AEQUITAS Rulechain post) | `docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md` |

All 4 occurrences matched a File node; **0** app blob links matched
no File node. The other 338 GitHub links in the bodies are repo
homepages, other repositories, or non-blob URLs — not file references.

**Library blob links: 0.** No
`github.com/jessrsd2025-svg/museintelligence-library/blob/…` link
appears in any of the 580 bodies, so **0 library blob links were
skipped**. (6 links to the library repo homepage exist, but they are
not blob links and carry no file path.) Library blob links could
never produce an edge anyway: the library is populated at Repository
+ Module level only, so no library File nodes exist for them to point
at. If a future snapshot contains library blob links, the generator
will count and report them the same way.

### Sources (3)

| source_id | Locator | Retrieved |
| --- | --- | --- |
| `SRC-LIBRARY-INDEX-2026-11-27` | museintelligence-library index.json (580 entries) + library/<year>/<month>/*.md — human-reviewed: no | 2026-11-27T16:42:05Z |
| `SRC-APP-REPO-9A62A86` | The 66 app-repo File paths, parsed from neo4j/migrate_repository_map.cypher @ 9a62a86 — human-reviewed: no | 2026-11-28 |
| `SRC-BLOG-ONTOLOGY-2026-11-28` | Jesse's direction that the jessrsd_blog ontology is the connective tissue (shared RAG, Neo4j mapping, MCP context) — human-reviewed: no | 2026-11-28 |

No claim in this migration is VERIFIED_FACT. Post content is
reproduced from the library snapshot (human-reviewed: no).

### Pinned content SHAs

**All 580 Post nodes carry a verified `content_sha`** — the SHA-256
of the actual library file bytes (13,549,126 bytes total). The unit
tests re-hash all 580 files and compare. Do not present a Post node
as SHA-verified unless its digest matches its file.

## How to regenerate

The migration is generated, not hand-written. Re-run the generator
after any library re-scrape (the snapshot will grow to 583 / 584
posts once Jesse publishes 18272 and the library is re-scraped):

```
python3 tools/build_blog_ontology.py
```

It reads `museintelligence-library/index.json` + the post files and
`neo4j-migration/neo4j/migrate_repository_map.cypher` (for the 66
File paths), and writes `neo4j/migrate_blog_ontology.cypher`. It is
deterministic: re-running produces byte-identical output (verified
by `tests/test_blog_ontology.py`, which runs the generator twice
into temp files and compares SHA-256 digests against each other and
against the staged file). It prints the counts it generated
(Blog/Post, CONTAINS/LINKS_TO/REFERENCES, self-links, unmatched
URLs, media URLs, library blob links skipped, app blob links
matching no File node).

Options: `--library <path>` (library root),
`--repo-map-cypher <path>`, `--output <path>`.

## How to set up Neo4j

Same as the repo-map migration (see
`docs/neo4j-migration.md`): install a Neo4j 5.x server (Neo4j
Desktop, or the official Docker image), note its Bolt URI (default
`neo4j://localhost:7687`) and credentials (default user `neo4j`),
install the driver (`pip install neo4j` — the `neo4j-driver`
package name is deprecated since 6.0.0, do NOT use it), and set
`NEO4J_URI` / `NEO4J_USER` / `NEO4J_PASSWORD` (never put a password
in a file or in a shell history entry you intend to keep).

## How to run

All commands run from the repository root (the paths below assume
the migration files are at `neo4j/`, `tools/`, `tests/`, `docs/` as
in this staging directory). **Run the repo-map migration FIRST**
(`neo4j/migrate_repository_map.cypher`): the REFERENCES edges need
its File nodes to exist. If the repo-map migration has not been
applied, the REFERENCES `MATCH` clauses simply match nothing and
those 2 edges are not created (no error, but the graph is
incomplete — the §7 verification query will show REFERENCES 0).

Use the STAGED runner (`tools/neo4j_migrate.py` in this directory),
not the original — the original false-positives on 32 statements
(see "Runner note" above). The flag for selecting the migration
file is `--cypher`.

**Step 1 — validate (no connection, no driver needed):**
```
python3 tools/neo4j_migrate.py --check --cypher neo4j/migrate_blog_ontology.cypher
```
Checks that the Cypher file parses as balanced statements with
recognised keywords. Exit 0 on success. Expected: `check: 1675
statements` / `check: OK`.

**Step 2 — dry run (default; no connection, no driver needed):**
```
python3 tools/neo4j_migrate.py --dry-run --cypher neo4j/migrate_blog_ontology.cypher
```
Prints every statement that would run, in order (1,675 statements),
and exits without connecting. Running the runner with no flags is
the same as `--dry-run` (but defaults to the repo-map Cypher, so
pass `--cypher` for this migration).

**Step 3 — apply (human approval required):**
```
python3 tools/neo4j_migrate.py --apply --confirm --cypher neo4j/migrate_blog_ontology.cypher
```
`--apply` without `--confirm` is REFUSED (exit 1, nothing executed,
no connection opened). With `--confirm`, the runner prints a
human-approval warning, connects, and runs the statements in order,
logging each one with its result (counters). Exit 0 on success,
exit 3 if the apply fails part-way.

**Step 4 — verify (read-only, after the migration):**
Run the §7 verification queries in
`neo4j/migrate_blog_ontology.cypher` against the database
(read-only). Expected results (this migration alone):
- Node counts: Blog 1, Post 580.
- Edge counts: CONTAINS 580, LINKS_TO 509, REFERENCES 2.
- `MATCH (p:Post) WHERE p.content_sha IS NULL RETURN count(p);`
  → 0 (every Post carries a verified content_sha).
- `MATCH (p:Post) WHERE p.content_sha IS NOT NULL RETURN count(p);`
  → 580.
- With the repo-map migration also applied, the label counts add:
  Repository 2, Module 19, File 66, Tool 6, Gate 18, Source 5,
  Claim 6; and the relationship counts add: CONTAINS 85,
  DEPENDS_ON 19, USES 9, PROVENANCE 6, GATED_BY 6.

**Re-running the migration is a no-op** (MERGE + ON CREATE SET), so it
is safe to re-run after a partial failure — but only with human
approval each time.

## Gating

- **Human approval required (gate E3).** `--apply` requires `--confirm`
  in the same invocation, and the runner prints a human-approval
  warning before connecting. Do not run `--apply --confirm` without
  Jesse's explicit approval as Human Supervisor.
- **The migration is a parent/human action, never a subagent action**
  (agents.md §2.5). The graph subagent may NEVER execute Neo4j write
  queries or Cypher migrations.
- **Run AFTER the repo-map migration.** The REFERENCES edges need the
  66 File nodes; the repo-map migration creates them.
- **No causal edges (PC-001 fail-closed).** The runner does not check
  this at apply time — the guarantee comes from the Cypher file itself
  (only CONTAINS, LINKS_TO, REFERENCES appear as relationship types)
  and the unit tests that assert it.
- **No VERIFIED_FACT promotion.** No claim in this migration is
  VERIFIED_FACT. Post content is reproduced from the library
  snapshot (human-reviewed: no).
- **No credentials in files or logs.** The password comes from the
  environment or a `getpass` prompt; it is never logged and never
  written to disk.

## Read-only default

After the migration, the graph is queried read-only by the graph
subagent and Neo4jContextMiddleware (agents.md §2.5, §3.5) through
`museintelligence/neo4j_query.py`:

- `query_subgraph(driver, query, parameters)` validates the query with
  `validate_read_only` before it is sent: any write keyword (CREATE,
  MERGE, SET, DELETE, REMOVE, DROP, DETACH, FOREACH, GRANT, REVOKE,
  DENY — case-insensitive, whole-word), `CALL apoc.*`, or a
  `CALL { ... }` subquery raises `ValueError` and is never executed.
- The session is opened READ-only (`default_access_mode="READ"`); the
  module never opens a read-write session.
- `render_svg(nodes, edges)` renders a deterministic SVG: nodes and
  edges are sorted by their identifiers, coordinates are derived from
  the sorted order, and no timestamps are emitted. The SVG carries
  `navigation_suitability="0"`: the map is for orientation, never
  navigation or causal inference.
- The `neo4j` package is imported lazily, so the module imports cleanly
  with no driver installed and no server running.

## Limitations (stated plainly)

- **The Cypher is statically validated only.** It has NOT been executed
  against a live Neo4j instance in this VM. There is no Neo4j server
  here and the `neo4j` package is not installed. The `--check` mode
  validates balanced statements and recognised keywords; the unit
  tests validate the Cypher text, the generator's determinism, the
  dry-run path, and the write-rejection logic. None of that proves the
  Cypher executes correctly against a real Neo4j server — the first
  live run may surface syntax or constraint issues, and must be done
  with human approval (see "How to run").
- **Execution requires a Neo4j server + Jesse's approval.** Do not
  run `--apply --confirm` without both.
- **The snapshot is 580 posts @ e274753 (retrieval
  2026-11-27T16:42:05Z).** Three published posts are NOT included —
  18325 (Repository MCP Map and Gemini Architecture Review), 18327
  (2025 Year in Review: US Crypto Policy Tracker), 18333 (agents.md
  and the jessrsd Repository MCP Map) — plus unpublished post 18272
  (Runtime Model: Open-Source Backend). Jesse deferred the re-scrape
  ("Don't worry about post 583, 584 or 18272. We will be back later
  for them.", 2026-11-28). Re-run the generator after the next
  library re-scrape to regenerate from the fuller snapshot; the
  counts in §7 and in the tests must be updated to match.
- **LINKS_TO covers internal post links only.** 4 internal post URLs
  (13 occurrences) do not resolve to a post in the snapshot (see the
  table above); they are counted, not silently dropped. External
  links (LinkedIn, arXiv, Hugging Face, other sites) are not edges.
  Media URLs are not edges.
- **REFERENCES covers app-repo blob links only, and only 2 exist.**
  The blog rarely links to app-repo files by blob URL. Library blob
  links: 0 found in this snapshot. If a future snapshot contains
  library blob links, they still produce no edge (no library File
  nodes exist) — the generator will count and report them.
- **REFERENCES needs the repo-map migration first.** The 2 REFERENCES
  edges point at File nodes created by
  `neo4j/migrate_repository_map.cypher`. Applying this migration
  before the repo-map migration leaves REFERENCES at 0.
- **The runner's statement splitter is a static heuristic** (it handles
  single-quoted strings with doubled-quote escaping and strips `//`
  and `/* ... */` comments). It is not a full Cypher parser. The
  staged runner additionally fixes the bracket-counting false
  positive (see "Runner note"); the fix counts brackets only outside
  string literals.
- **The 580-post inventory is the library @ e274753.** If the library
  has moved on (a re-scrape adds posts), the migration is stale —
  regenerate from the new snapshot and re-verify the counts in §7
  before applying.
