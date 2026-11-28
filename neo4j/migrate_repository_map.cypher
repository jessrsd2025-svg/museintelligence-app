// =============================================================================
// MuseIntelligence ICD203 — Neo4j Cypher migration: repository map
// File: neo4j/migrate_repository_map.cypher
//
// Purpose: populate the Neo4j repository-map graph (LangChain proposal §10;
// AGENTS.md §17, Phase 4) from the app repository at commit 9a62a86
// (66 files) and the companion library repository at commit e274753.
// The graph is the Spatial-mode context for the graph subagent and
// Neo4jContextMiddleware (agents.md §2.5, §3.5): a map for orientation,
// never navigation (navigation_suitability = 0).
//
// Baseline:
//   - App repo:  github.com/jessrsd2025-svg/museintelligence-app @ 9a62a86
//     "governance(deepagents): reconcile 0.7.42 baseline, five-agent
//     registry, PC-001 fail-closed, and acceptance suite" (2026-11-28).
//     66 files: the 42-file baseline (39 @ 01d10f8 + agents.md,
//     docs/repository-mcp-roadmap.svg,
//     docs/jessrsd-post-quantum-repository-mcp-map.svg) plus the 24
//     reconciliation files added at 9a62a86.
//   - Library repo: github.com/jessrsd2025-svg/museintelligence-library
//     @ e274753 (580-post snapshot, retrieval 2026-11-27T16:42:05Z).
//     The library is populated at Repository + Module level only;
//     file-level library population is a follow-up (see
//     docs/neo4j-migration.md, Limitations).
//
// Epistemic status: every Claim node is SOURCE_REPORTED unless a human
// has reviewed its source. No claim in this file is VERIFIED_FACT.
// Content SHAs below are the verified SHA-256 digests of the files as
// pushed (see docs/neo4j-migration.md); files without a verified digest
// carry path + size only — no digest is invented.
//
// Governance (non-negotiable):
//   - Idempotent: every node is created with MERGE, never CREATE.
//     Re-running this migration is a no-op (ON CREATE SET only).
//   - No causal edges: the four prohibited causal predicates named in
//     governance/PC-001-amendment.md are ABSENT as relationship types
//     (PC-001 fail-closed; agents.md §8.1 Gate C2). Only the five edge
//     types of the §10 schema appear: CONTAINS, DEPENDS_ON, PROVENANCE,
//     GATED_BY, USES.
//   - Read-only by default: the graph subagent queries this graph; it
//     never writes to it (agents.md §2.5). This migration is a
//     parent/human-signed action (gate E3), never a subagent action.
//   - How to run: tools/neo4j_migrate.py --check, then --dry-run, then
//     --apply --confirm with human approval. See docs/neo4j-migration.md.
//
// Sources (provenance triad in docs/neo4j-migration.md):
//   - SRC-APP-AGENTS-2026-11-25 — AGENTS.md (203,998 bytes) — §11, §12,
//     §13, §17. human-reviewed: no.
//   - SRC-APP-SPEC-2026-11-25 — data/renderings/museintelligence-icd203-
//     gemini-spec.md (15,200 bytes) — the 15-section ICD203 app spec.
//     human-reviewed: no. All Gemini-derived claims SOURCE_REPORTED.
//   - SRC-LANGCHAIN-2026-11-26 — docs/langchain_deep_agents_subagents.md
//     §10 (graph schema), §9 (graph subagent). human-reviewed: no.
//   - SRC-AGENTS-MD-2026-11-28 — agents.md §2.5, §3.5, §8.1.
//     human-reviewed: no.
// =============================================================================

// -----------------------------------------------------------------------------
// §1. Constraints and indexes (Neo4j 5+; IF NOT EXISTS keeps this idempotent).
// Source: LangChain proposal §10 schema; task spec (unique File.path,
// Source.source_id, Repository.name; indexes Claim.epistemic_tag, Gate.id).
// -----------------------------------------------------------------------------
CREATE CONSTRAINT repository_name_unique IF NOT EXISTS
  FOR (r:Repository) REQUIRE r.name IS UNIQUE;
CREATE CONSTRAINT file_path_unique IF NOT EXISTS
  FOR (f:File) REQUIRE f.path IS UNIQUE;
CREATE CONSTRAINT source_id_unique IF NOT EXISTS
  FOR (s:Source) REQUIRE s.source_id IS UNIQUE;
CREATE CONSTRAINT module_key_unique IF NOT EXISTS
  FOR (m:Module) REQUIRE m.key IS UNIQUE;
CREATE CONSTRAINT tool_id_unique IF NOT EXISTS
  FOR (t:Tool) REQUIRE t.id IS UNIQUE;
CREATE CONSTRAINT claim_id_unique IF NOT EXISTS
  FOR (c:Claim) REQUIRE c.id IS UNIQUE;
CREATE INDEX claim_epistemic_tag IF NOT EXISTS
  FOR (c:Claim) ON (c.epistemic_tag);
CREATE INDEX gate_id_index IF NOT EXISTS
  FOR (g:Gate) ON (g.id);

// -----------------------------------------------------------------------------
// §2. Repository nodes.
// Source: app repo @ 9a62a86 (66 files); library repo @ e274753 (580 posts).
// -----------------------------------------------------------------------------
MERGE (r:Repository {name: 'museintelligence-app'})
  ON CREATE SET
    r.head_commit = '9a62a86cc7b2b64eb0bfb7013cc85ed9bd722638',
    r.head_short = '9a62a86',
    r.file_count = 66,
    r.url = 'https://github.com/jessrsd2025-svg/museintelligence-app',
    r.license = 'Apache 2.0',
    r.retrieval_timestamp = '2026-11-28T16:00:00Z';
MERGE (r:Repository {name: 'museintelligence-library'})
  ON CREATE SET
    r.head_commit = 'e274753',
    r.head_short = 'e274753',
    r.file_count = 580,
    r.file_count_note = '580 published WordPress posts (snapshot), not repository files',
    r.url = 'https://github.com/jessrsd2025-svg/museintelligence-library',
    r.license = 'Apache 2.0',
    r.retrieval_timestamp = '2026-11-27T16:42:05Z';

// -----------------------------------------------------------------------------
// §3. Module nodes, and CONTAINS edges from each Repository.
// Source: agents.md §7 (39-file inventory @ 01d10f8) + the 3 post-baseline
// files + the 24 reconciliation files @ 9a62a86. Module `key` is
// "<repo>:<module path>" so module names stay unique across repositories.
// -----------------------------------------------------------------------------
MERGE (m:Module {key: 'app:root'})
  ON CREATE SET m.name = '(root)', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:.github/workflows'})
  ON CREATE SET m.name = '.github/workflows', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:data'})
  ON CREATE SET m.name = 'data', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:data/documents'})
  ON CREATE SET m.name = 'data/documents', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:data/envelopes'})
  ON CREATE SET m.name = 'data/envelopes', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:data/renderings'})
  ON CREATE SET m.name = 'data/renderings', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:docs'})
  ON CREATE SET m.name = 'docs', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:examples'})
  ON CREATE SET m.name = 'examples', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:museintelligence'})
  ON CREATE SET m.name = 'museintelligence', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:templates'})
  ON CREATE SET m.name = 'templates', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:tests'})
  ON CREATE SET m.name = 'tests', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:tests/acceptance/deepagents'})
  ON CREATE SET m.name = 'tests/acceptance/deepagents', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:tools'})
  ON CREATE SET m.name = 'tools', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:wiki'})
  ON CREATE SET m.name = 'wiki', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:governance'})
  ON CREATE SET m.name = 'governance', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:agents'})
  ON CREATE SET m.name = 'agents', m.repository = 'museintelligence-app';
MERGE (m:Module {key: 'app:agents/contracts'})
  ON CREATE SET m.name = 'agents/contracts', m.repository = 'museintelligence-app';
// Library modules (Repository + Module level only; see header note).
MERGE (m:Module {key: 'library:library'})
  ON CREATE SET m.name = 'library', m.repository = 'museintelligence-library';
MERGE (m:Module {key: 'library:readingroom'})
  ON CREATE SET m.name = 'readingroom', m.repository = 'museintelligence-library';

// CONTAINS: Repository -> Module.
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:root'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:.github/workflows'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:data'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:data/documents'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:data/envelopes'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:data/renderings'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:docs'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:examples'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:museintelligence'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:templates'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:tests'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:tests/acceptance/deepagents'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:tools'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:wiki'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:governance'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:agents'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-app'}), (m:Module {key: 'app:agents/contracts'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-library'}), (m:Module {key: 'library:library'}) MERGE (r)-[:CONTAINS]->(m);
MATCH (r:Repository {name: 'museintelligence-library'}), (m:Module {key: 'library:readingroom'}) MERGE (r)-[:CONTAINS]->(m);

// -----------------------------------------------------------------------------
// §4. File nodes (all 66 app files @ 9a62a86) and CONTAINS edges (Module -> File).
// Source: agents.md §7 (39 files @ 01d10f8, sizes verified) + the 3
// post-baseline files + the 24 reconciliation files @ 9a62a86 (sizes and
// SHA-256 digests verified at push time). content_sha is present ONLY where
// the digest was verified; all other files carry path + size only.
// Sizes are bytes at the stated commit.
// -----------------------------------------------------------------------------

// --- Module: (root) — 8 files ---
MERGE (f:File {path: '.gitignore'}) ON CREATE SET f.size = 265, f.module = 'root';
MERGE (f:File {path: 'AGENTS.md'}) ON CREATE SET f.size = 203998, f.module = 'root', f.note = 'Tier 2 constitution';
MERGE (f:File {path: 'LICENSE'}) ON CREATE SET f.size = 11349, f.module = 'root', f.note = 'Apache 2.0';
MERGE (f:File {path: 'README.md'}) ON CREATE SET f.size = 10172, f.module = 'root', f.content_sha = 'bcad398039cedc85236553eb1137d60c70e4c731df7cf88f582a9da66705d2e5';
MERGE (f:File {path: 'ROADMAP.md'}) ON CREATE SET f.size = 4224, f.module = 'root';
MERGE (f:File {path: 'config.example.yaml'}) ON CREATE SET f.size = 706, f.module = 'root';
MERGE (f:File {path: 'agents.md'}) ON CREATE SET f.size = 53054, f.module = 'root', f.content_sha = '53af2addca73c07e01a2ad40fcb124dfecf314390189d18b54e0decb6eea8bdd', f.note = 'Tier 4 runtime spec';
MERGE (f:File {path: 'quarantine.md'}) ON CREATE SET f.size = 966, f.module = 'root';

// --- Module: .github/workflows — 1 file ---
MERGE (f:File {path: '.github/workflows/gates.yml'}) ON CREATE SET f.size = 991, f.module = '.github/workflows';

// --- Module: data — 2 files ---
MERGE (f:File {path: 'data/quarantine.json'}) ON CREATE SET f.size = 1030, f.module = 'data';
MERGE (f:File {path: 'data/registry.json'}) ON CREATE SET f.size = 619, f.module = 'data';

// --- Module: data/documents — 1 file ---
MERGE (f:File {path: 'data/documents/.gitkeep'}) ON CREATE SET f.size = 0, f.module = 'data/documents';

// --- Module: data/envelopes — 1 file ---
MERGE (f:File {path: 'data/envelopes/.gitkeep'}) ON CREATE SET f.size = 0, f.module = 'data/envelopes';

// --- Module: data/renderings — 2 files ---
MERGE (f:File {path: 'data/renderings/museintelligence-icd203-gemini-spec.md'}) ON CREATE SET f.size = 15200, f.module = 'data/renderings', f.note = 'Full 15-section app spec';
MERGE (f:File {path: 'data/renderings/museintelligence-icd203-gemini.md'}) ON CREATE SET f.size = 2965, f.module = 'data/renderings', f.note = 'Short stored rendering (62 lines)';

// --- Module: docs — 11 files ---
MERGE (f:File {path: 'docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md'}) ON CREATE SET f.size = 35648, f.module = 'docs';
MERGE (f:File {path: 'docs/crypto-policy-tracker-arxiv-paper.md'}) ON CREATE SET f.size = 35753, f.module = 'docs';
MERGE (f:File {path: 'docs/jessrsd-repository-mcp-map.svg'}) ON CREATE SET f.size = 26923, f.module = 'docs', f.note = 'Dark theater repo map (35 files @ 1ff8027)';
MERGE (f:File {path: 'docs/langchain_deep_agents_subagents.md'}) ON CREATE SET f.size = 35868, f.module = 'docs';
MERGE (f:File {path: 'docs/repository-mcp-map-gemini-review.md'}) ON CREATE SET f.size = 6568, f.module = 'docs';
MERGE (f:File {path: 'docs/repository-mcp-map.svg'}) ON CREATE SET f.size = 24166, f.module = 'docs', f.note = 'Repo map (33 files @ 9a70e91)';
MERGE (f:File {path: 'docs/wordpress-posts.md'}) ON CREATE SET f.size = 13689381, f.module = 'docs', f.note = '577-post scrape snapshot (2023-12-22 to 2026-11-25)';
MERGE (f:File {path: 'docs/jessrsd-post-quantum-repository-mcp-map.svg'}) ON CREATE SET f.size = 35820, f.module = 'docs', f.content_sha = 'ff9577b10470eeb1809013fecc7e44c12711f383c8956ea60559108a473ea2c7', f.note = 'Post-quantum repo map (39 files @ 01d10f8)';
MERGE (f:File {path: 'docs/repository-mcp-roadmap.svg'}) ON CREATE SET f.size = 61607, f.module = 'docs', f.content_sha = 'bfd96e31801340cec4bdde3ec7e13b93a2958ba3451493eb98759db636054a49', f.note = 'Revised road map (five agents, 0.7.42)';
MERGE (f:File {path: 'docs/governance-reconciliation.md'}) ON CREATE SET f.size = 12949, f.module = 'docs', f.content_sha = '8c0eab9885ac8242afb46c87f02a9344931ddc94e33f15e1b2c14aefde29838e';
MERGE (f:File {path: 'docs/deepagents-acceptance-report.md'}) ON CREATE SET f.size = 10348, f.module = 'docs', f.content_sha = 'ee23504c65ee463e0d028247ad50d1ae1f17aed459f079d1b823bd51963ed0cb';

// --- Module: examples — 1 file ---
MERGE (f:File {path: 'examples/market_envelope_example.json'}) ON CREATE SET f.size = 565, f.module = 'examples';

// --- Module: museintelligence — 11 files ---
MERGE (f:File {path: 'museintelligence/__init__.py'}) ON CREATE SET f.size = 677, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/__main__.py'}) ON CREATE SET f.size = 2502, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/gates.py'}) ON CREATE SET f.size = 3316, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/github.py'}) ON CREATE SET f.size = 3111, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/ingest.py'}) ON CREATE SET f.size = 5037, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/market.py'}) ON CREATE SET f.size = 6223, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/model.py'}) ON CREATE SET f.size = 10351, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/provenance.py'}) ON CREATE SET f.size = 7740, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/quarantine.py'}) ON CREATE SET f.size = 8918, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/render.py'}) ON CREATE SET f.size = 6443, f.module = 'museintelligence';
MERGE (f:File {path: 'museintelligence/server.py'}) ON CREATE SET f.size = 23714, f.module = 'museintelligence';

// --- Module: templates — 1 file ---
MERGE (f:File {path: 'templates/06_market_sentiment_envelope.json'}) ON CREATE SET f.size = 4639, f.module = 'templates';

// --- Module: tests — 2 files ---
MERGE (f:File {path: 'tests/__init__.py'}) ON CREATE SET f.size = 56, f.module = 'tests';
MERGE (f:File {path: 'tests/test_museintelligence.py'}) ON CREATE SET f.size = 13032, f.module = 'tests', f.note = '38 tests (all pass)';

// --- Module: tests/acceptance/deepagents — 14 files (all @ 9a62a86) ---
MERGE (f:File {path: 'tests/acceptance/deepagents/conftest.py'}) ON CREATE SET f.size = 9797, f.module = 'tests/acceptance/deepagents', f.content_sha = '6bc99784aec6d438a9fee20a80e75952a90c4534dc0f97bfbb8e6206f41cfe7e';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_registry.py'}) ON CREATE SET f.size = 10270, f.module = 'tests/acceptance/deepagents', f.content_sha = '4668d4f456c53091267841e458ec17ba5c50840463f0d124e9f63568de91294c';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_contracts.py'}) ON CREATE SET f.size = 7655, f.module = 'tests/acceptance/deepagents', f.content_sha = '381b9a932a27447b56676b504fb757d305e3d91b46015785bda4079ea1900dc9';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_isolation.py'}) ON CREATE SET f.size = 5331, f.module = 'tests/acceptance/deepagents', f.content_sha = '03f4e9a34a558d5c3f5c9e4fe8381906e06314d720fd734ece1b5b71ddca3eac';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_middleware.py'}) ON CREATE SET f.size = 7955, f.module = 'tests/acceptance/deepagents', f.content_sha = '413426b92f63c84284235e41de9f074bc331a7539b59e9ae2055c9eaa9921dfd';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_permissions.py'}) ON CREATE SET f.size = 9164, f.module = 'tests/acceptance/deepagents', f.content_sha = '0ebec0d535a419cacf55a483384141170f3cfa1b4b276ba573f05cddeef66bad';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_provenance.py'}) ON CREATE SET f.size = 5850, f.module = 'tests/acceptance/deepagents', f.content_sha = '0081941c183c8b5d1f56fb8c3583a94ad9dc95c3009fa599830c124420c85477';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_interdictions.py'}) ON CREATE SET f.size = 5563, f.module = 'tests/acceptance/deepagents', f.content_sha = '2c40dbd2fc4e4979667a04fda827cc19efda00081f1ee559adc9166d60e657ef';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_pc001.py'}) ON CREATE SET f.size = 6680, f.module = 'tests/acceptance/deepagents', f.content_sha = 'cb13cd44f16b59d19d0d1e2a4a6055e48fd18b19441f2e0e12cb1e6d08cbcdf3';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_human_approval.py'}) ON CREATE SET f.size = 5569, f.module = 'tests/acceptance/deepagents', f.content_sha = '7ed7f33a65b8a351477d141a18b373d37ca465748f5a1b330759847ec7211124';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_graph_governance.py'}) ON CREATE SET f.size = 4658, f.module = 'tests/acceptance/deepagents', f.content_sha = '8abb452da815d3b4b68e63442fdbaf8bd2a5ee843e7861fea9374d139f4f2203';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_ooda.py'}) ON CREATE SET f.size = 4472, f.module = 'tests/acceptance/deepagents', f.content_sha = '03e78bf8a3ba5cd07a93157d421f32570653c1c47189a41042213dec76d3a9ec';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_runtime_pinning.py'}) ON CREATE SET f.size = 6151, f.module = 'tests/acceptance/deepagents', f.content_sha = 'eee7c286cd56edcf81a9b0c2a5741d02a747415ffc33ff496c12e2cd58564ab6';
MERGE (f:File {path: 'tests/acceptance/deepagents/test_release_gate.py'}) ON CREATE SET f.size = 5461, f.module = 'tests/acceptance/deepagents', f.content_sha = '282f551c958d26be841beddcf16e03245a6e4bd43071215ebf5badbd28b811a8';

// --- Module: tools — 2 files ---
MERGE (f:File {path: 'tools/aequitas_gate_linter.py'}) ON CREATE SET f.size = 40894, f.module = 'tools', f.note = '18-gate linter CLI (16 pass / 0 fail / 2 manual)';
MERGE (f:File {path: 'tools/github_call.py'}) ON CREATE SET f.size = 10214, f.module = 'tools', f.note = 'TOOL-GH-01 implementation';

// --- Module: wiki — 1 file ---
MERGE (f:File {path: 'wiki/index.md'}) ON CREATE SET f.size = 29616, f.module = 'wiki';

// --- Module: governance — 2 files (@ 9a62a86) ---
MERGE (f:File {path: 'governance/PC-001-amendment.md'}) ON CREATE SET f.size = 8942, f.module = 'governance', f.content_sha = '2fd94d676c2021ff16ca86d8bd83acd301cb3e3722d993e27ce266866aed5f6d', f.note = 'PC-001 fail-closed, Human Supervisor approved 2026-11-28';
MERGE (f:File {path: 'governance/policy_conflict_register.md'}) ON CREATE SET f.size = 15742, f.module = 'governance', f.content_sha = '6ac31f3719c2ea4f391919c843b99449c3fe4b560ae2b3c48ab7c64939c9994b', f.note = 'PC-001 to PC-009';

// --- Module: agents — 1 file (@ 9a62a86) ---
MERGE (f:File {path: 'agents/registry.yaml'}) ON CREATE SET f.size = 13882, f.module = 'agents', f.content_sha = '93c4a5e23b3461d7579c0611b36b60a8d5c14ff0e1e1feaa7036d9d742c25bd9', f.note = 'MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0 (five agents)';

// --- Module: agents/contracts — 5 files (@ 9a62a86) ---
MERGE (f:File {path: 'agents/contracts/ingest.yaml'}) ON CREATE SET f.size = 2542, f.module = 'agents/contracts', f.content_sha = '50cb5d2befc60f0119ee9772f11bb9b532f1dd9dfb4ba1c6eed366ce0bc73edf';
MERGE (f:File {path: 'agents/contracts/research.yaml'}) ON CREATE SET f.size = 2727, f.module = 'agents/contracts', f.content_sha = '1131a04722d6929ef74a04cd07e9389ebf7814590723f2b0ac5195dfc38e635f';
MERGE (f:File {path: 'agents/contracts/graph.yaml'}) ON CREATE SET f.size = 2624, f.module = 'agents/contracts', f.content_sha = '31d054e9c24fba7c8ece387133d7af394d4b76a42c4b86991ba9cf2cda9848cb';
MERGE (f:File {path: 'agents/contracts/gate.yaml'}) ON CREATE SET f.size = 2907, f.module = 'agents/contracts', f.content_sha = '156610e4ffe412e67f8e1696ee28aec6ea96801d7ee05dec2f12ba2daa71ddd1';
MERGE (f:File {path: 'agents/contracts/render.yaml'}) ON CREATE SET f.size = 2768, f.module = 'agents/contracts', f.content_sha = '1f40df1ea268c9b6c9a4e87d8d9fabc646bd15aa260e77d1638984441da6edb6';

// CONTAINS: Module -> File (one edge per file; grouped by module).
MATCH (m:Module {key: 'app:root'}), (f:File {path: '.gitignore'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'AGENTS.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'LICENSE'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'README.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'ROADMAP.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'config.example.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'agents.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:root'}), (f:File {path: 'quarantine.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:.github/workflows'}), (f:File {path: '.github/workflows/gates.yml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data'}), (f:File {path: 'data/quarantine.json'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data'}), (f:File {path: 'data/registry.json'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data/documents'}), (f:File {path: 'data/documents/.gitkeep'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data/envelopes'}), (f:File {path: 'data/envelopes/.gitkeep'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data/renderings'}), (f:File {path: 'data/renderings/museintelligence-icd203-gemini-spec.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:data/renderings'}), (f:File {path: 'data/renderings/museintelligence-icd203-gemini.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/crypto-policy-tracker-arxiv-paper.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/jessrsd-repository-mcp-map.svg'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/langchain_deep_agents_subagents.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/repository-mcp-map-gemini-review.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/repository-mcp-map.svg'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/wordpress-posts.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/jessrsd-post-quantum-repository-mcp-map.svg'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/repository-mcp-roadmap.svg'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/governance-reconciliation.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:docs'}), (f:File {path: 'docs/deepagents-acceptance-report.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:examples'}), (f:File {path: 'examples/market_envelope_example.json'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/__init__.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/__main__.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/gates.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/github.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/ingest.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/market.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/model.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/provenance.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/quarantine.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/render.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:museintelligence'}), (f:File {path: 'museintelligence/server.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:templates'}), (f:File {path: 'templates/06_market_sentiment_envelope.json'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests'}), (f:File {path: 'tests/__init__.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests'}), (f:File {path: 'tests/test_museintelligence.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/conftest.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_registry.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_contracts.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_isolation.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_middleware.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_permissions.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_provenance.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_interdictions.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_pc001.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_human_approval.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_graph_governance.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_ooda.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_runtime_pinning.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tests/acceptance/deepagents'}), (f:File {path: 'tests/acceptance/deepagents/test_release_gate.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tools'}), (f:File {path: 'tools/aequitas_gate_linter.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:tools'}), (f:File {path: 'tools/github_call.py'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:wiki'}), (f:File {path: 'wiki/index.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:governance'}), (f:File {path: 'governance/PC-001-amendment.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:governance'}), (f:File {path: 'governance/policy_conflict_register.md'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents'}), (f:File {path: 'agents/registry.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents/contracts'}), (f:File {path: 'agents/contracts/ingest.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents/contracts'}), (f:File {path: 'agents/contracts/research.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents/contracts'}), (f:File {path: 'agents/contracts/graph.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents/contracts'}), (f:File {path: 'agents/contracts/gate.yaml'}) MERGE (m)-[:CONTAINS]->(f);
MATCH (m:Module {key: 'app:agents/contracts'}), (f:File {path: 'agents/contracts/render.yaml'}) MERGE (m)-[:CONTAINS]->(f);

// -----------------------------------------------------------------------------
// §5. DEPENDS_ON edges (File -> File).
// Only where a real dependency exists in the repository (a file runs, reads,
// renders, tests, or embeds another). No inferred or speculative edges.
// Source: AGENTS.md §6 (TOOL-GH-01 facade), §1 (layout), agents.md §7.
// -----------------------------------------------------------------------------
MATCH (a:File {path: '.github/workflows/gates.yml'}), (b:File {path: 'tools/aequitas_gate_linter.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'museintelligence/github.py'}), (b:File {path: 'tools/github_call.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'museintelligence/quarantine.py'}), (b:File {path: 'data/quarantine.json'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'wiki/index.md'}), (b:File {path: 'museintelligence/render.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'wiki/index.md'}), (b:File {path: 'docs/wordpress-posts.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'agents.md'}), (b:File {path: 'docs/langchain_deep_agents_subagents.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'agents.md'}), (b:File {path: 'AGENTS.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'docs/repository-mcp-roadmap.svg'}), (b:File {path: 'agents.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'agents/registry.yaml'}), (b:File {path: 'agents.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'governance/policy_conflict_register.md'}), (b:File {path: 'governance/PC-001-amendment.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'docs/governance-reconciliation.md'}), (b:File {path: 'agents.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'tests/acceptance/deepagents/test_pc001.py'}), (b:File {path: 'governance/PC-001-amendment.md'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'tests/acceptance/deepagents/test_registry.py'}), (b:File {path: 'agents/registry.yaml'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'tests/acceptance/deepagents/test_runtime_pinning.py'}), (b:File {path: 'agents/registry.yaml'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'tests/acceptance/deepagents/conftest.py'}), (b:File {path: 'agents/registry.yaml'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'docs/deepagents-acceptance-report.md'}), (b:File {path: 'tests/acceptance/deepagents/conftest.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'museintelligence/server.py'}), (b:File {path: 'museintelligence/github.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'museintelligence/server.py'}), (b:File {path: 'museintelligence/market.py'}) MERGE (a)-[:DEPENDS_ON]->(b);
MATCH (a:File {path: 'README.md'}), (b:File {path: 'docs/repository-mcp-roadmap.svg'}) MERGE (a)-[:DEPENDS_ON]->(b);

// -----------------------------------------------------------------------------
// §6. Tool nodes (the six OBSERVE panel tools) and USES edges (Module -> Tool).
// Source: ICD203 app spec §7 (OBSERVE panel tools table); AGENTS.md §6;
// LangChain proposal §7. TOOL-MKT-01 output is SENTIMENT_ONLY.
// -----------------------------------------------------------------------------
MERGE (t:Tool {id: 'TOOL-GH-01'})
  ON CREATE SET t.name = 'Commit-anchor verifier', t.role = 'GitHub reads only at pinned 40-hex commit SHAs; branch names refused';
MERGE (t:Tool {id: 'TOOL-MKT-01'})
  ON CREATE SET t.name = 'Market-signal tool', t.role = 'SENTIMENT_ONLY; never event evidence; graph_mutation_authorized false; human_review_required true';
MERGE (t:Tool {id: 'TOOL-OSINT-DOC-01'})
  ON CREATE SET t.name = 'Document OSINT observation', t.role = 'OBSERVE panel tool';
MERGE (t:Tool {id: 'TOOL-GEO-01'})
  ON CREATE SET t.name = 'Spatial / GeoJSON observation', t.role = 'OBSERVE panel tool; [lon, lat] order; navigation_suitability 0';
MERGE (t:Tool {id: 'TOOL-CHAIN-01'})
  ON CREATE SET t.name = 'Chainlink Proof of Reserve / oracle observation', t.role = 'OBSERVE panel tool; PoR hashes are integrity anchors, never event evidence alone';
MERGE (t:Tool {id: 'TOOL-SENSOR-01'})
  ON CREATE SET t.name = 'Sensor / telemetry observation', t.role = 'OBSERVE panel tool';

// USES: Module -> Tool. museintelligence/server.py is the MCP access layer
// exposing the OBSERVE tools; tools/github_call.py implements TOOL-GH-01;
// examples/ holds the TOOL-MKT-01 market-envelope example; data/ holds
// the market-sentiment envelopes.
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-GH-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-MKT-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-OSINT-DOC-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-GEO-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-CHAIN-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:museintelligence'}), (t:Tool {id: 'TOOL-SENSOR-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:tools'}), (t:Tool {id: 'TOOL-GH-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:examples'}), (t:Tool {id: 'TOOL-MKT-01'}) MERGE (m)-[:USES]->(t);
MATCH (m:Module {key: 'app:data'}), (t:Tool {id: 'TOOL-MKT-01'}) MERGE (m)-[:USES]->(t);

// -----------------------------------------------------------------------------
// §7. Gate nodes (the 18 AEQUITAS gates).
// Source: AGENTS.md §13; agents.md §8.1. Status is the linter baseline for
// the app repository: 16 PASS / 0 FAIL / 2 MANUAL (D2, E3). D2 and E3 are
// MANUAL by design and are confirmed by a human, never by the scan.
// -----------------------------------------------------------------------------
MERGE (g:Gate {id: 'A1'}) ON CREATE SET g.name = 'Immutable Identifiers', g.status = 'PASS';
MERGE (g:Gate {id: 'A2'}) ON CREATE SET g.name = 'Deterministic Canonicalization (RFC 8785)', g.status = 'PASS';
MERGE (g:Gate {id: 'A3'}) ON CREATE SET g.name = 'Pinned Dependencies', g.status = 'PASS';
MERGE (g:Gate {id: 'A4'}) ON CREATE SET g.name = 'Source Decomposition', g.status = 'PASS';
MERGE (g:Gate {id: 'B1'}) ON CREATE SET g.name = 'No Silent Upgrades', g.status = 'PASS';
MERGE (g:Gate {id: 'B2'}) ON CREATE SET g.name = 'Market & Oracle Containment', g.status = 'PASS';
MERGE (g:Gate {id: 'B3'}) ON CREATE SET g.name = 'OCR & Schema Hygiene', g.status = 'PASS';
MERGE (g:Gate {id: 'B4'}) ON CREATE SET g.name = 'Summary Isolation', g.status = 'PASS';
MERGE (g:Gate {id: 'C1'}) ON CREATE SET g.name = 'Zero Autonomous Mutations', g.status = 'PASS';
MERGE (g:Gate {id: 'C2'}) ON CREATE SET g.name = 'Non-Causal Edges Only', g.status = 'PASS';
MERGE (g:Gate {id: 'C3'}) ON CREATE SET g.name = 'Spatial Non-Navigability', g.status = 'PASS';
MERGE (g:Gate {id: 'C4'}) ON CREATE SET g.name = 'Visual Grammar Alignment', g.status = 'PASS';
MERGE (g:Gate {id: 'D1'}) ON CREATE SET g.name = 'No Skill Smells', g.status = 'PASS';
MERGE (g:Gate {id: 'D2'}) ON CREATE SET g.name = 'Context vs. Authorization Separation', g.status = 'MANUAL';
MERGE (g:Gate {id: 'D3'}) ON CREATE SET g.name = 'Air-Gap & Telemetry Safety', g.status = 'PASS';
MERGE (g:Gate {id: 'E1'}) ON CREATE SET g.name = 'Deterministic Routing', g.status = 'PASS';
MERGE (g:Gate {id: 'E2'}) ON CREATE SET g.name = 'Audit Trail Completeness', g.status = 'PASS';
MERGE (g:Gate {id: 'E3'}) ON CREATE SET g.name = 'Human Sign-Off', g.status = 'MANUAL';

// -----------------------------------------------------------------------------
// §8. Source nodes (provenance triad: source_id, source_locator,
// retrieval_timestamp). human-reviewed: no for all five; every claim
// grounded in them is SOURCE_REPORTED. Day-precision timestamps use
// midnight UTC where the exact time was not recorded.
// -----------------------------------------------------------------------------
MERGE (s:Source {source_id: 'SRC-APP-REPO-9A62A86'})
  ON CREATE SET
    s.source_locator = 'https://github.com/jessrsd2025-svg/museintelligence-app',
    s.retrieval_timestamp = '2026-11-28T16:00:00Z',
    s.human_reviewed = false,
    s.note = 'App repository at commit 9a62a86 (66 files)';
MERGE (s:Source {source_id: 'SRC-APP-AGENTS-2026-11-25'})
  ON CREATE SET
    s.source_locator = 'AGENTS.md @ 01d10f8 (203,998 bytes)',
    s.retrieval_timestamp = '2026-11-25T00:00:00Z',
    s.human_reviewed = false,
    s.note = 'Tier 2 constitution; §11 conventions, §12 protocol, §13 gates, §17 Neo4j';
MERGE (s:Source {source_id: 'SRC-APP-SPEC-2026-11-25'})
  ON CREATE SET
    s.source_locator = 'data/renderings/museintelligence-icd203-gemini-spec.md (15,200 bytes)',
    s.retrieval_timestamp = '2026-11-25T00:00:00Z',
    s.human_reviewed = false,
    s.note = '15-section ICD203 app spec; Gemini-derived claims SOURCE_REPORTED';
MERGE (s:Source {source_id: 'SRC-LANGCHAIN-2026-11-26'})
  ON CREATE SET
    s.source_locator = 'docs/langchain_deep_agents_subagents.md §10 (graph schema)',
    s.retrieval_timestamp = '2026-11-26T15:52:00Z',
    s.human_reviewed = false,
    s.note = 'Deep Agents integration proposal; graph schema and SVG context';
MERGE (s:Source {source_id: 'SRC-QWEN-HF-2026-11-27'})
  ON CREATE SET
    s.source_locator = 'https://huggingface.co/Qwen/Qwen2.5-7B-Instruct',
    s.retrieval_timestamp = '2026-11-27T00:00:00Z',
    s.human_reviewed = false,
    s.note = 'Qwen/Qwen2.5-7B-Instruct main revision; pin candidate a09a35458c702b33eeacc393d103063234e8bc28, NOT applied';

// -----------------------------------------------------------------------------
// §9. Claim nodes, PROVENANCE edges (Claim -> Source), and GATED_BY edges
// (Claim -> Gate). Every claim is SOURCE_REPORTED. No claim is
// VERIFIED_FACT. A claim whose source is missing is INCOMPLETE_PROVENANCE
// and must not be created.
// -----------------------------------------------------------------------------
MERGE (c:Claim {id: 'CLAIM-PC001-FAIL-CLOSED'})
  ON CREATE SET
    c.text = 'PC-001 is approved fail-closed: a prohibited causal predicate is rejected and quarantined; no automatic downgrade to a neutral relationship is performed.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-PC001-FAIL-CLOSED'}), (s:Source {source_id: 'SRC-APP-REPO-9A62A86'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-PC001-FAIL-CLOSED'}), (g:Gate {id: 'C2'}) MERGE (c)-[:GATED_BY]->(g);

MERGE (c:Claim {id: 'CLAIM-FIVE-AGENTS'})
  ON CREATE SET
    c.text = 'The canonical registry is five executable subagents: ingest, research, graph, gate, render. The six specialist roles are responsibility mappings within those five contracts.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-FIVE-AGENTS'}), (s:Source {source_id: 'SRC-APP-REPO-9A62A86'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-FIVE-AGENTS'}), (g:Gate {id: 'C2'}) MERGE (c)-[:GATED_BY]->(g);

MERGE (c:Claim {id: 'CLAIM-DEEPAGENTS-0742'})
  ON CREATE SET
    c.text = 'The Deep Agents harness baseline is 0.7.42 (release 2026-11-26). The pin candidate is the 0.7.42 release commit bbda2294c784600b507551eb7858d42de44b75d8, which must be re-verified via TOOL-GH-01 before install.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-DEEPAGENTS-0742'}), (s:Source {source_id: 'SRC-APP-REPO-9A62A86'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-DEEPAGENTS-0742'}), (g:Gate {id: 'A3'}) MERGE (c)-[:GATED_BY]->(g);

MERGE (c:Claim {id: 'CLAIM-QWEN-PIN-UNAPPLIED'})
  ON CREATE SET
    c.text = 'The Qwen model pin candidate a09a35458c702b33eeacc393d103063234e8bc28 is NOT applied; it needs Human Supervisor approval.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-QWEN-PIN-UNAPPLIED'}), (s:Source {source_id: 'SRC-QWEN-HF-2026-11-27'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-QWEN-PIN-UNAPPLIED'}), (g:Gate {id: 'A3'}) MERGE (c)-[:GATED_BY]->(g);

MERGE (c:Claim {id: 'CLAIM-MKT-SENTIMENT-ONLY'})
  ON CREATE SET
    c.text = 'Market signals are SENTIMENT_ONLY: never event evidence, and never authorize a graph mutation.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-MKT-SENTIMENT-ONLY'}), (s:Source {source_id: 'SRC-APP-SPEC-2026-11-25'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-MKT-SENTIMENT-ONLY'}), (g:Gate {id: 'B2'}) MERGE (c)-[:GATED_BY]->(g);

MERGE (c:Claim {id: 'CLAIM-NO-CAUSAL-EDGES'})
  ON CREATE SET
    c.text = 'No causal edges are asserted in the repository map. Claims from distinct source types stay separate nodes.',
    c.epistemic_tag = 'SOURCE_REPORTED';
MATCH (c:Claim {id: 'CLAIM-NO-CAUSAL-EDGES'}), (s:Source {source_id: 'SRC-APP-AGENTS-2026-11-25'}) MERGE (c)-[:PROVENANCE]->(s);
MATCH (c:Claim {id: 'CLAIM-NO-CAUSAL-EDGES'}), (g:Gate {id: 'C2'}) MERGE (c)-[:GATED_BY]->(g);

// -----------------------------------------------------------------------------
// §10. Verification queries (run these AFTER the migration, read-only).
// Expected results are stated; a mismatch means the migration is incomplete.
//   MATCH (n) RETURN labels(n) AS label, count(n) AS n ORDER BY label;
//     Expect: Repository 2, Module 19, File 66, Tool 6, Gate 18,
//     Source 5, Claim 6.
//   MATCH (f:File) RETURN count(f) AS files;                        // Expect 66
//   MATCH ()-[r]->() RETURN type(r) AS rel, count(r) AS n ORDER BY rel;
//     Expect: CONTAINS 85, DEPENDS_ON 19, USES 9, PROVENANCE 6, GATED_BY 6.
//   MATCH (c:Claim) WHERE c.epistemic_tag <> 'SOURCE_REPORTED' RETURN c;
//     Expect: 0 rows (every claim in this migration is SOURCE_REPORTED;
//     no claim is promoted to the highest epistemic tag).
//   MATCH (f:File) WHERE f.content_sha IS NOT NULL RETURN count(f);
//     Expect: 28 (README, agents.md, road map SVG, post-quantum SVG, and
//     the 24 reconciliation files).
// -----------------------------------------------------------------------------
// End of migration. Re-running this file is a no-op (MERGE + ON CREATE SET).
// The graph subagent and Neo4jContextMiddleware query this graph read-only
// (museintelligence/neo4j_query.py); they never write to it.
