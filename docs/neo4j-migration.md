# Neo4j Cypher Migration — MuseIntelligence Repository Map (Phase 4)

## What it is

This directory stages the Phase 4 Neo4j migration for MuseIntelligence
(AGENTS.md §17; agents.md §3.5 Neo4jContextMiddleware). It loads the
repository map — the 66-file app repository @ commit `9a62a86`, its
modules, its governed claims, its sources, its 18 acceptance gates, and
its six OBSERVE tools — into a Neo4j graph, so the graph subagent can
query the repository map read-only and render a deterministic SVG.

The migration is a **gated human action** (gate E3). It is a
parent/human-signed action, never a subagent action (agents.md §2.5).
The graph subagent may NEVER execute Neo4j write queries or Cypher
migrations; it queries this graph read-only through
`museintelligence/neo4j_query.py`.

**Status: statically validated only.** The Cypher in
`neo4j/migrate_repository_map.cypher` has been checked by the runner's
`--check` mode (balanced statements, recognised keywords), by the
AEQUITAS gate linter (16 pass / 0 fail / 2 manual — D2 and E3, manual
by design), and by the unit tests in `tests/test_neo4j_migration.py`
(17 pass). It has **NOT** been executed against a live Neo4j instance
in this VM — there is no Neo4j server here and the `neo4j` Python
package is not installed. Execution requires a Neo4j server and Jesse's
approval as Human Supervisor (see "How to run" below).

## Files

| Path | What it is |
| --- | --- |
| `neo4j/migrate_repository_map.cypher` | The migration: constraints + indexes, then idempotent MERGE statements (255 statements) |
| `tools/neo4j_migrate.py` | Stdlib runner: `--check`, `--dry-run` (default), `--apply --confirm` |
| `museintelligence/neo4j_query.py` | Read-only query module for the graph subagent / Neo4jContextMiddleware |
| `tests/test_neo4j_migration.py` | Stdlib unittest (no `neo4j` package, no live server); 17 tests |
| `docs/neo4j-migration.md` | This document |
| `docs/neo4j-agents-md-section17.md` | Replacement text for AGENTS.md §17 (the parent applies it at push time) |

## Schema

### Node types (7)

| Label | Key properties | Count | Source |
| --- | --- | --- | --- |
| `Repository` | `name` (unique), `url`, `commit_sha`, `visibility` | 2 | app repo @ 9a62a86; library repo @ e274753 |
| `Module` | `key` (unique), `name`, `repository` | 19 | agents.md §7 (39-file inventory @ 01d10f8) + reconciliation files @ 9a62a86 |
| `File` | `path` (unique), `size_bytes`, `content_sha` (where verified) | 66 | app repo @ 9a62a86 |
| `Claim` | `id` (unique), `text`, `epistemic_tag` | 6 | governed claims (see below) |
| `Source` | `source_id` (unique), `source_locator`, `retrieval_timestamp` | 5 | provenance records |
| `Gate` | `id`, `name`, `status` (`PASS`/`FAIL`/`MANUAL`) | 18 | AGENTS.md §13; agents.md §8.1 |
| `Tool` | `id` (unique), `name`, `role` | 6 | ICD203 app spec §7 (TOOL-*-01); Cypher §6 sets only `name`/`role` — `kind`, `graph_mutation_authorized`, `human_review_required` are registry-level attributes (agents/registry.yaml), not Cypher properties |

Constraints (created first): unique constraints on `File.path`,
`Source.source_id`, `Repository.name`, `Module.key`, `Tool.id`,
`Claim.id`. Indexes: on `Claim.epistemic_tag` and `Gate.id`.

### Edge types (5)

| Type | From → To | Count | Rule |
| --- | --- | --- | --- |
| `CONTAINS` | Repository → Module, Module → File | 85 | Repository contains its modules; a module contains its files |
| `DEPENDS_ON` | File → File | 19 | Only where a real dependency exists in the repo (e.g. `github.py` → `github_call.py`; `agents.md` → `langchain_deep_agents_subagents.md`) |
| `PROVENANCE` | Claim → Source | 6 | Every claim points at the source it was drawn from |
| `GATED_BY` | Claim → Gate | 6 | Every claim names the gate that governs it |
| `USES` | Module → Tool | 9 | The `museintelligence` module uses all six OBSERVE tools; `tools` uses TOOL-GH-01; `examples` and `data` use TOOL-MKT-01 |

**No causal edges.** The four prohibited causal predicates (named in
governance/PC-001-amendment.md) never appear as relationship types in
this migration — PC-001 fail-closed (AGENTS.md §8; agents.md §6.3,
§8.1 Gate C2). The Cypher file does not name them at all, so even a
plain grep is clean. The unit tests assert this.

### Governed claims (6)

Every claim in the migration carries `epistemic_tag = 'SOURCE_REPORTED'`.
No claim in this migration is VERIFIED_FACT. A claim is VERIFIED_FACT
only after a human reviewer has reviewed its source and signed off
(gate E3) — that has not happened for any claim here, and the migration
does not perform it.

| Claim | Statement | Source | Gate |
| --- | --- | --- | --- |
| `CLAIM-PC001-FAIL-CLOSED` | Prohibited causal predicates are rejected and blocked (fail-closed); they are never auto-downgraded to RELATED_TO | SRC-APP-REPO-9A62A86 | C2 |
| `CLAIM-FIVE-AGENTS` | The canonical registry is exactly five executable subagents (ingest, research, graph, gate, render) | SRC-APP-REPO-9A62A86 | C2 |
| `CLAIM-DEEPAGENTS-0742` | Deep Agents baseline is 0.7.42; pin candidate bbda2294… (CANDIDATE, re-verify via TOOL-GH-01) | SRC-APP-REPO-9A62A86 | A3 |
| `CLAIM-QWEN-PIN-UNAPPLIED` | Qwen SHA a09a35458c… is a pin candidate, NOT applied; needs Jesse's approval | SRC-QWEN-HF-2026-11-27 | A3 |
| `CLAIM-MKT-SENTIMENT-ONLY` | TOOL-MKT-01 output is SENTIMENT_ONLY, never event evidence | SRC-APP-SPEC-2026-11-25 | B2 |
| `CLAIM-NO-CAUSAL-EDGES` | This migration contains no causal edges | SRC-APP-AGENTS-2026-11-25 | C2 |

### Sources (5)

| source_id | Locator | Retrieved |
| --- | --- | --- |
| `SRC-APP-REPO-9A62A86` | https://github.com/jessrsd2025-svg/museintelligence-app @ 9a62a86 | 2026-11-28T16:00:00Z |
| `SRC-APP-AGENTS-2026-11-25` | AGENTS.md @ 01d10f8 (203,998 bytes) — human-reviewed: no | 2026-11-25T00:00:00Z |
| `SRC-APP-SPEC-2026-11-25` | data/renderings/museintelligence-icd203-gemini-spec.md @ 01d10f8 (15,200 bytes) — human-reviewed: no | 2026-11-25T00:00:00Z |
| `SRC-LANGCHAIN-2026-11-26` | langchain_deep_agents_subagents.md (15 sections) | 2026-11-26T00:00:00Z |
| `SRC-QWEN-HF-2026-11-27` | Qwen/Qwen2.5-7B-Instruct, Hugging Face API, main revision a09a35458c… | 2026-11-27T00:00:00Z |

Day-precision timestamps use midnight UTC where the exact time was not
recorded. All Gemini-derived claims are SOURCE_REPORTED, never
VERIFIED_FACT (the ICD203 app spec is a governed rendering, not a
verified fact).

### Gates (18)

16 PASS / 0 FAIL / 2 MANUAL (D2, E3) — the linter baseline for the app
repository (AGENTS.md §13; agents.md §8.1). D2 (Context vs.
Authorization Separation) and E3 (Human Sign-Off) are MANUAL by design.

### Pinned content SHAs

28 of the 66 File nodes carry a verified `content_sha`: README.md,
agents.md, docs/repository-mcp-roadmap.svg,
docs/jessrsd-post-quantum-repository-mcp-map.svg, and the 24
reconciliation files @ 9a62a86 (agents/registry.yaml is both a key file
and one of the 24). The other 38 File nodes are path-only (their SHAs
were not verified at push time) — they are recorded as `path` + size
where known, without a SHA. Do not present a path-only File node as
SHA-verified. The library repository is populated at Repository +
Module level only (library, readingroom); file-level library
population is a follow-up — do not invent library file structure.

## How to set up Neo4j

1. Install a Neo4j server (Neo4j Desktop, or Neo4j Community/Enterprise
   from https://neo4j.com/download/, or the official Docker image).
   The migration targets Neo4j 5.x.
2. Start the server and note its Bolt URI (default
   `neo4j://localhost:7687`) and credentials (default user `neo4j`).
3. Install the Python driver (official `neo4j` package — the
   `neo4j-driver` package name is deprecated since 6.0.0, do NOT use
   it):
   ```
   pip install neo4j
   ```
   Python 3.11–3.15 is supported by the driver.
4. Set the connection environment variables (never put a password in a
   file or in a shell history entry you intend to keep):
   ```
   export NEO4J_URI=neo4j://localhost:7687
   export NEO4J_USER=neo4j
   export NEO4J_PASSWORD=<your password>
   ```
   If `NEO4J_PASSWORD` is not set and `--apply` is given, the runner
   prompts for it with `getpass` (the password is never echoed, never
   logged, and never written to disk).

## How to run

All commands run from the repository root (the paths below assume the
migration files are at `neo4j/`, `tools/`, `museintelligence/`,
`tests/`, `docs/` as in this staging directory).

**Step 1 — validate (no connection, no driver needed):**
```
python3 tools/neo4j_migrate.py --check
```
Checks that the Cypher file parses as balanced statements with
recognised keywords. Exit 0 on success.

**Step 2 — dry run (default; no connection, no driver needed):**
```
python3 tools/neo4j_migrate.py --dry-run
```
Prints every statement that would run, in order (255 statements), and
exits without connecting. Running the runner with no flags is the same
as `--dry-run`.

**Step 3 — apply (human approval required):**
```
python3 tools/neo4j_migrate.py --apply --confirm
```
`--apply` without `--confirm` is REFUSED (exit 1, nothing executed,
no connection opened). With `--confirm`, the runner prints a
human-approval warning, connects, and runs the statements in order,
logging each one with its result (counters). Exit 0 on success,
exit 3 if the apply fails part-way.

**Step 4 — verify (read-only, after the migration):**
Run the §10 verification queries in `neo4j/migrate_repository_map.cypher`
against the database (read-only). Expected results:
- Node counts: Repository 2, Module 19, File 66, Tool 6, Gate 18,
  Source 5, Claim 6.
- Edge counts: CONTAINS 85, DEPENDS_ON 19, USES 9, PROVENANCE 6,
  GATED_BY 6.
- `MATCH (c:Claim) WHERE c.epistemic_tag <> 'SOURCE_REPORTED' RETURN c;`
  → 0 rows (every claim is SOURCE_REPORTED).
- `MATCH (f:File) WHERE f.content_sha IS NOT NULL RETURN count(f);`
  → 28.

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
- **No causal edges (PC-001 fail-closed).** The runner does not check
  this at apply time — the guarantee comes from the Cypher file itself
  (no causal relationship types) and the unit tests that assert it.
- **No VERIFIED_FACT promotion.** All claims are SOURCE_REPORTED. A claim
  is VERIFIED_FACT only after a human reviewer has reviewed its source
  and signed off (gate E3) — that has not happened for any claim here,
  and the migration does not perform it.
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
  tests validate the Cypher text, the dry-run path, and the
  write-rejection logic. None of that proves the Cypher executes
  correctly against a real Neo4j server — the first live run may
  surface syntax or constraint issues, and must be done with human
  approval (see "How to run").
- **Execution requires a Neo4j server + Jesse's approval.** Do not
  run `--apply --confirm` without both.
- **Pinned SHAs cover 28 of 66 files.** The other 38 File nodes are
  path-only; their content SHAs were not verified at push time. The
  migration does not claim SHA verification for them.
- **Library file-level population is a follow-up.** The library
  repository is present at Repository + Module level only. Do not
  invent library file structure.
- **The 66-file inventory is the app repo @ 9a62a86.** If the repo has
  moved on (a later commit adds or renames files), the migration is
  stale — regenerate the File/Module nodes from the new HEAD and
  re-verify the counts in §10 before applying.
- **The runner's statement splitter is a static heuristic** (it handles
  single-quoted strings with doubled-quote escaping and strips `//`
  and `/* ... */` comments). It is not a full Cypher parser.
