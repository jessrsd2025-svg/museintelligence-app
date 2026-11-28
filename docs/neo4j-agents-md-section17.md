# AGENTS.md §17 — replacement text for the "Neo4j Cypher migration" bullet

Replace the existing first bullet of §17 ("Limitations & open items"),
which currently begins `**Neo4j Cypher migration (unbuilt):**`, with the
bullet below. The rest of §17 is unchanged. Do NOT edit AGENTS.md
directly from the migration staging area — the parent applies this
replacement at push time, with Jesse's approval as Human Supervisor.

---

- **Neo4j Cypher migration (built 2026-11-28, Phase 4):** the Human
  Supervisor asked for the migration on 2026-11-28, so the
  repository-map migration is now built and staged in this repository
  (`neo4j/migrate_repository_map.cypher`, 255 statements; runner
  `tools/neo4j_migrate.py`; read-only query module
  `museintelligence/neo4j_query.py`; tests
  `tests/test_neo4j_migration.py`; doc `docs/neo4j-migration.md`). It
  loads the repository map — 66 files @ 9a62a86, 19 modules, 6 governed
  claims, 5 sources, 18 gates, 6 OBSERVE tools — into Neo4j as
  idempotent MERGE statements (constraints + indexes first). No causal
  edges: the four prohibited causal predicates never appear as
  relationship types (PC-001 fail-closed, Gate C2). All six claims are
  SOURCE_REPORTED; none is VERIFIED_FACT. The runner defaults to
  `--dry-run` and refuses `--apply` without `--confirm`; applying the
  migration is a gated human action (gate E3) — a parent/human-signed
  action, never a subagent action. The graph subagent queries the graph
  read-only (Neo4jContextMiddleware never opens a read-write session).
  LIMITATIONS: the Cypher is statically validated only (runner
  `--check`, linter 16 pass / 0 fail / 2 manual, 17 unit tests pass) —
  it has NOT been executed against a live Neo4j instance; execution
  requires a Neo4j server plus the Human Supervisor's approval. Pinned
  content SHAs cover 28 of the 66 files; the other 38 are path-only.
  The library repository is populated at Repository + Module level
  only. The Chainlink Proof of Reserve and tokenized Treasury
  attestation migration named as a follow-up in the ICD203 rendering is
  a separate data-level migration and is still NOT built.
