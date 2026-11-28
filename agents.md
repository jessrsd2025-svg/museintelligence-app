# agents.md — Runtime Agent Operating Spec (MuseIntelligence ICD203)

## Document control

- **File:** `agents.md` (lowercase, repo root of `museintelligence-app`).
- **Document class:** Runtime multi-agent orchestration and subagent contract specification.
- **Baseline:** `museintelligence-app`, `main`, commit `01d10f8` (full SHA `01d10f88c28c7d68b31e60ca2de79ec7994320af`, 39 files).
- **Harness:** `langchain-ai/deepagents` (MIT), baseline 0.7.42 (current release 2026-11-26; inspected at 0.7.41 by Gemini 4 Hydrogen on 2026-11-28, baseline since updated to 0.7.42); pin candidate `bbda2294c784600b507551eb7858d42de44b75d8` (the 0.7.42 release commit; CANDIDATE — must be re-verified via TOOL-GH-01 at build time (Gate A3) before the harness is installed). The superseded 0.7.41 pin candidate `87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a` was verified to exist via the authenticated GitHub connector on 2026-11-28; do not use it as the pin.
- **Runtime model:** `Qwen/Qwen2.5-7B-Instruct` (Apache 2.0, Hugging Face). Pin candidate (Hugging Face API, verified 2026-11-28): `a09a35458c702b33eeacc393d103063234e8bc28` (current main revision, stable since 2025-01-12). The Qwen SHA is NOT applied yet — it needs the Human Supervisor's approval.
- **Written:** 2026-11-28. **Status:** SOURCE_REPORTED / GENERATED_ANALYSIS — nothing in this document is VERIFIED_FACT without Human Supervisor (Jesse Marshall) sign-off (Gate E3).
- **Human Supervisor:** Jesse Marshall.

## Epistemic notice

This document is a runtime operating spec. It operationalises the LangChain Deep Agents integration proposal (`docs/langchain_deep_agents_subagents.md`, WordPress post 18296) against the live Deep Agents harness (0.7.42 baseline; inspected at 0.7.41) and the 39 files of the app repo at commit `01d10f8`. Every Deep Agents claim is SOURCE_REPORTED from the live repository and documentation, never VERIFIED_FACT. No subagent and no model ever assigns VERIFIED_FACT — promotion to VERIFIED_FACT is forbidden without explicit Human Supervisor review at Gate E3. A subagent's output is GENERATED_ANALYSIS until it passes the AEQUITAS gates.

## Sources

- `SRC-DEEPAGENTS-GH-2026-11-26` — https://github.com/langchain-ai/deepagents — retrieved 2026-11-26T15:47:00Z — human-reviewed: no — the harness (MIT, public, created 2025-07-27; principles, features, quickstart, security posture).
- `SRC-DEEPAGENTS-DOCS-2026-11-26` — https://docs.langchain.com/oss/python/deepagents/overview — retrieved 2026-11-26T15:46:00Z — human-reviewed: no — built-in tools, `create_deep_agent` returns a compiled LangGraph graph.
- `SRC-GEMINI-DESIGN-2026-11-28` — Gemini 4 Hydrogen, Google AI Studio chat "MuseIntelligence Deliverable Design Proposal" — retrieved 2026-11-28 — human-reviewed: no — the design this document implements, including the deepagents drift items (§0, inspected at 0.7.41; baseline since updated to 0.7.42) and the exact middleware assembly order.
- `SRC-APP-AGENTS-2026-11-25` — `AGENTS.md` in `museintelligence-app` @ `01d10f8` (203,998 bytes) — human-reviewed: no — house rules, §11 conventions, §12 execution protocol, §13 gates, §17 Neo4j migration (unbuilt in the 01d10f8 snapshot; built 2026-11-28, app repo commit c74c64b).
- `SRC-APP-SPEC-2026-11-25` — `data/renderings/museintelligence-icd203-gemini-spec.md` @ `01d10f8` (15,200 bytes) — human-reviewed: no — the 15-section ICD203 app spec (governance, triggers, tools, acceptance criteria).
- `SRC-LANGCHAIN-PROPOSAL-2026-11-26` — `docs/langchain_deep_agents_subagents.md` @ `01d10f8` (35,868 bytes) — human-reviewed: no — the integration proposal (3 middleware, 5 subagents, OODA, Neo4j graph context).
- `SRC-LINTER-2026-11-28` — `tools/aequitas_gate_linter.py` @ `01d10f8` (40,894 bytes), read at build time — human-reviewed: no — the 18 gate IDs and predicates (A1–A4, B1–B4, C1–C4, D1–D3, E1–E3) used in §8.
- `SRC-TREE-01D10F8-2026-11-28` — GitHub API tree for `museintelligence-app` @ `01d10f8`, fetched at build time — human-reviewed: no — the 39 file paths and sizes in §7.
- `SRC-LIBRARY-HEAD-2026-11-28` — GitHub API, `museintelligence-library` HEAD `e274753` (2026-11-28T14:26:13Z), 580-post snapshot — human-reviewed: no — the companion library's current state (see §7 note).
- `SRC-QWEN-HF-2026-11-28` — Hugging Face API, `Qwen/Qwen2.5-7B-Instruct`, fetched at build time — human-reviewed: no — the Qwen pin candidate SHA `a09a35458c702b33eeacc393d103063234e8bc28`, lastModified 2025-01-12T02:10:10Z.

---

## 1. Purpose, scope & relationship to AGENTS.md and the LangChain proposal

### 1.1 Role of agents.md vs AGENTS.md vs the proposal

- **AGENTS.md** (203,998 bytes, Tier 2 Governance Constitution) is the house rules: the ICD203 epistemic framework, the 577-row WordPress source index, §11 conventions, §12 execution protocol, §13 gate rules, and §17 (Neo4j migration built 2026-11-28 @ c74c64b, Phase 4). It is always loaded read-only by MemoryMiddleware in OODA Orient.
- **docs/langchain_deep_agents_subagents.md** (35,868 bytes, Integration Proposal 2026-11-26, WordPress post 18296) introduced Deep Agents as the orchestration layer below AEQUITAS, defining three middleware (AequitasGateMiddleware, ProvenanceMiddleware, Neo4jContextMiddleware) and five subagents (ingest, render, gate, graph, research).
- **agents.md** (this document) is the Runtime Agent Operating Spec — Tier 4 Binding Contracts plus harness wiring. It operationalises the proposal against deepagents 0.7.42 (baseline; live inspected at 0.7.41 by Gemini 4 Hydrogen, 2026-11-28) and the 39 files at commit `01d10f8`. It does not replace AGENTS.md or the proposal; it implements them at runtime.

### 1.2 Six-tier governance hierarchy

Precedence, highest first. A higher tier takes precedence over a lower one unconditionally.

| Rank | Tier |
| --- | --- |
| 1 | Human-Approved Policy (Human Supervisor sign-off; GCP §17 / Workspace Addendum compliance) |
| 2 | AGENTS.md |
| 3 | AEQUITAS Gate (deterministic 18-gate linter and 6 interdiction triggers, executed in Python outside the LLM) |
| 4 | Task Contract (per-subagent binding scope) |
| 5 | CHAIN.md Dispatch |
| 6 | Model Preference (LLM reasoning, Deep Agents default prompts, harness defaults) |

Where agents.md, a Deep Agents default prompt (`BASE_AGENT_PROMPT`, `DEFAULT_SUBAGENT_PROMPT`, `MEMORY_SYSTEM_PROMPT`), or model output conflicts with AGENTS.md or an AEQUITAS gate, the higher tier wins unconditionally.

### 1.3 Explicit rejection of "trust the LLM"

The Deep Agents README states a "trust the LLM" model: the agent can do anything its tools allow, and boundaries are enforced at the tool/sandbox level, not by expecting the model to self-police. MuseIntelligence does NOT adopt that posture. The model is a reasoning engine only (Rank 6). It never grades its own work (RubricMiddleware LLM-as-a-judge is prohibited), it never promotes claims to VERIFIED_FACT, and it never enforces its own containment. Boundaries are enforced deterministically outside the model by: (a) AequitasGateMiddleware and ProvenanceMiddleware, (b) FilesystemPermission and PolicyWrapper backend guards, (c) explicit `FilesystemMiddleware(tools=[...])` allow-lists, (d) `GeneralPurposeSubagentProfile(enabled=False)`, and (e) LangGraph HumanInTheLoopMiddleware interrupts wired to Gates D2 and E3.

### 1.4 Drift reconciliation — 2026-11-26 proposal vs live deepagents 0.7.42 (inspected at 0.7.41)

Gemini 4 Hydrogen inspected the live deepagents repository (0.7.41) on 2026-11-28 and recorded nine drift items against the 2026-11-26 proposal. This document carries all nine into the build. (Baseline update 2026-11-28: the baseline is now 0.7.42, the current release (2026-11-26; release commit `bbda2294c784600b507551eb7858d42de44b75d8`); the 0.7.41 inspection is historical. The repo has since moved — HEAD is now `575b6d92`, 2026-11-28T08:14:57Z. The drift items below describe 0.7.x behaviour and remain in force; the pin candidate is now `bbda2294` (CANDIDATE — re-verify via TOOL-GH-01 at install time). The superseded 0.7.41 pin candidate `87f6080d` is a verified commit, not the current HEAD and not the pin.)

1. **TodoListMiddleware is OPT-IN since v0.7.0.** `create_deep_agent` no longer attaches TodoListMiddleware / `write_todos` or the todos channel unless `TodoListMiddleware()` (from `langchain.agents.middleware`) is explicitly passed. `read_todos` is UNVERIFIED in 0.7.41 (and not re-verified under the 0.7.42 baseline); only `write_todos` is documented.
2. **Exact assembly order.** Protected Core (FilesystemMiddleware → SubAgentMiddleware → `_ParentNotifierMiddleware` → SummarizationMiddleware → PatchToolCallsMiddleware → optional AsyncSubAgentMiddleware), then Caller `middleware=` (matching `.name` replaces in place; new middleware inserts AFTER the core and BEFORE profile extras, SkillsMiddleware, caching, MemoryMiddleware, HumanInTheLoopMiddleware, UnsupportedContentMiddleware, ModelRefusalMiddleware, excluded_tools).
3. **Protected scaffolding cannot be removed via `excluded_middleware`.** Excluding FilesystemMiddleware or SubAgentMiddleware via `HarnessProfile.excluded_middleware` raises ValueError. Disable the default general-purpose subagent via `GeneralPurposeSubagentProfile(enabled=False)`; restrict filesystem tools by replacing `FilesystemMiddleware(backend=..., tools=[...])` or `HarnessProfile.excluded_tools`.
4. **`delete` tool (>=0.7).** FilesystemMiddleware now exposes recursive delete when the backend implements `delete()`. MuseIntelligence MUST strip `delete` from subagent tool lists and deny it via FilesystemPermission on protected paths.
5. **Declarative FilesystemPermission rules (>=0.5.2, interrupt >=0.6.8).** Enforced by FilesystemMiddleware first-match-wins with a PERMISSIVE default — every policy MUST end with an explicit catch-all deny. Permissions do NOT govern custom tools, MCP tools, or sandbox execute calls.
6. **Subagent `mode="isolated"` vs `mode="fork"` (>=0.7.13) and `response_format` (>=0.5.3).** Fork inherits parent history/prompt prefix; structured JSON `response_format` is serialised into `ToolMessage.content`. MuseIntelligence mandates `mode="isolated"` plus typed `response_format` schemas.
7. **Direct backend instances (>=0.5.0/0.7).** Backend factory lambdas (`lambda rt: StateBackend(rt)`) and BackendContext are deprecated/removed; pass direct instances (`StateBackend()`, `FilesystemBackend(...)`, `CompositeBackend(...)`).
8. **ModelRefusalMiddleware (>=0.7.x).** Child subagent refusals return a structured refusal notice string (`_refusal_notice_for` in `middleware/subagents.py`) rather than crashing the parent; parent refusals raise `ModelRefusalError` unless caught.
9. **Memory prompt caveat (`middleware/memory.py`, Issue #2460).** The default `MEMORY_SYSTEM_PROMPT` prioritises editing memory via `edit_file` immediately; therefore `/memories/AGENTS.md` MUST be locked read-only (`FilesystemPermission(operations=["write"], paths=["/memories/**"], mode="deny")`) and `edit_file` withheld from unauthorised agents.

---

## 2. Subagent registry & binding task contracts

### 2.1 Parent orchestrator & disabling the uncontracted general-purpose subagent

The auto-added general-purpose subagent is DISABLED via `HarnessProfile(general_purpose_subagent=GeneralPurposeSubagentProfile(enabled=False))`. All delegation MUST target one of the five registered SubAgent contracts below. SubAgentMiddleware enforces unique `name` values and rejects unknown kwargs in TaskToolSchema (only `description` and `subagent_type` are valid). Private state isolation: SubAgentMiddleware strips `messages`, `todos`, `structured_response`, `skills_metadata`, `pinned_skills`, `_skill_tools_disclosed`, `_deepagents_forked_context`, `rubric`, and PrivateStateAttr channels across the `task()` boundary. Isolated SubAgent specs do NOT inherit the parent's custom `middleware=` list — every subagent spec MUST explicitly include `[ProvenanceMiddleware(), AequitasGateMiddleware(role=...)]` in its own middleware list.

### 2.2 Registry summary (all mode="isolated")

| Subagent | OODA | Filesystem tools | Custom tools | Paths (read) | Paths (write) |
| --- | --- | --- | --- | --- | --- |
| ingest | Observe | ls, read_file, glob, grep | TOOL-OSINT-DOC-01, TOOL-GH-01 | /data/documents/**, /examples/**, /templates/** | NONE (returns structured payload to parent) |
| research | Observe | read_file, write_file, ls, grep | TOOL-GH-01, TOOL-MKT-01 (optional, SENTIMENT_ONLY), gated MCPAdapter search | /data/documents/**, /wiki/** | /data/documents/notes/** only |
| graph | Orient | read_file, ls, glob | execute (read-only Cypher query wrapper only) | /docs/**, /data/registry.json, /data/envelopes/** | NONE |
| gate | Decide | read_file, ls, grep | execute (tools/aequitas_gate_linter.py only) | /** (excluding .env/secrets) | NONE |
| render | Act | read_file, write_file, edit_file, ls | none | /data/envelopes/**, /data/registry.json, /data/quarantine.json, /templates/** | /data/renderings/**, /wiki/** |

Note: `read_file` is always included in `FilesystemMiddleware(tools=[...])` because FilesystemMiddleware raises ValueError if `read_file` is omitted.

### 2.3 ingest — Observe

- **Purpose.** Ingest raw source documents (.md, .txt, .json; reject .pdf until Phase 3), extract source metadata, canonicalise payloads (RFC 8785 + SHA-256), register provenance.
- **Inputs.** `source_locator` (path under `/data/documents/` or a verified GitHub commit URI), `source_type`, optional `commit_sha` (40-hex).
- **Outputs** (`response_format=IngestReport`, JSON): `source_id`, `source_locator`, `retrieval_timestamp` (UTC ISO-8601), `rfc8785_sha256`, `epistemic_tag="SOURCE_REPORTED"`, `claims[]` (split by source type), `quarantine_triggers[]`.
- **Tools.** `FilesystemMiddleware(tools=["read_file","ls","glob","grep"])`, TOOL-OSINT-DOC-01, TOOL-GH-01.
- **Permissions.** Allow `["read"]` on `["/data/documents/**","/templates/**","/examples/**"]`; deny `["read","write"]` on `["/**"]` (catch-all deny, per §1.4 item 5).
- **May NEVER.** Write to `/data/registry.json`, `/data/envelopes/`, `/wiki/`, or Neo4j; accept floating Git branches/tags; ingest .pdf silently; merge claims from different source types; assign VERIFIED_FACT.

### 2.4 research — Observe

- **Purpose.** Scoped GitHub and OSINT research, verify external code/weight anchors via TOOL-GH-01, capture market signals via TOOL-MKT-01, emit sourced notes.
- **Inputs.** Research question, allowed domain/repo scope, optional `pin_ref` for TOOL-GH-01.
- **Outputs** (`response_format=ResearchReport`, JSON): `findings[]` (each tagged SOURCE_REPORTED or GENERATED_ANALYSIS with `source_id`, `source_locator`, `retrieval_timestamp`), `pinned_commits[]`, `sentiment_envelopes[]` (SENTIMENT_ONLY, `confidence_weight=0.0`, `graph_mutation_authorized=false`).
- **Tools.** `FilesystemMiddleware(tools=["read_file","write_file","ls","grep"])`, TOOL-GH-01, TOOL-MKT-01 (or TOOL-GEO-01, TOOL-CHAIN-01, TOOL-SENSOR-01 when explicitly contracted).
- **Permissions.** Allow `["read"]` on `["/data/documents/**","/wiki/**"]`; allow `["write"]` on `["/data/documents/notes/**"]` (`write_file` create-only on new note files; `edit_file` and `delete` excluded); deny `["read","write"]` on `["/**"]`.
- **May NEVER.** Treat TOOL-MKT-01 outputs as event evidence; authorise graph mutations; fetch external GitHub/Hugging Face artifacts by branch/tag instead of 40-hex SHA; overwrite existing source documents; promote claims to VERIFIED_FACT (promotion to VERIFIED_FACT is forbidden without explicit Human Supervisor review at Gate E3).

### 2.5 graph — Orient

- **Purpose.** Spatial mode context (`navigation_suitability=0`) by querying the repository/Neo4j map and rendering a deterministic SVG subgraph plus a structured node/edge list (Repository, Module, File, Claim, Source, Gate, Tool; edges CONTAINS, DEPENDS_ON, PROVENANCE, GATED_BY, USES).
- **Inputs.** Target task scope (file paths, claim IDs, or module names), current graph snapshot hash.
- **Outputs** (`response_format=GraphContextReport`, JSON): `navigation_suitability=0`, `nodes[]`, `edges[]`, `deterministic_svg` (UTF-8 SVG string), `svg_sha256`, `phase4_neo4j_status` (BUILT @ c74c64b, 2026-11-28 — the Human Supervisor authorised Phase 4).
- **Tools.** `FilesystemMiddleware(tools=["read_file","ls","glob"])`, restricted `execute` wrapper (read-only graph query / local static repo-map builder only; NO write Cypher CREATE, MERGE, SET, DELETE, REMOVE, DROP).
- **Permissions.** Allow `["read"]` on `["/docs/**","/data/registry.json","/data/envelopes/**","/museintelligence/**"]`; deny `["read","write"]` on `["/**"]`.
- **May NEVER.** Execute Neo4j write queries or Cypher migrations (AGENTS.md §17); create CAUSAL edges; merge nodes from distinct source types; write files anywhere; emit non-deterministic SVG layouts or timestamps.

### 2.6 gate — Decide

- **Purpose.** Execute deterministic AEQUITAS checks (`tools/aequitas_gate_linter.py` and the 6 interdiction triggers) against candidate claims/envelopes/artifacts, emit an immutable gate verdict (PASS, FAIL, MANUAL).
- **Inputs.** Candidate artifact path(s) or structured JSON payload, target gate scope (including D2/E3 manual flags).
- **Outputs** (`response_format=GateVerdictReport`, JSON): `linter_exit_code`, `gates_passed`, `gates_failed`, `gates_manual` (including D2 and E3), `triggered_interdictions[]`, `quarantine_required` (bool), `epistemic_tag="GENERATED_ANALYSIS"`.
- **Tools.** `FilesystemMiddleware(tools=["read_file","ls","grep"])`, restricted `execute` (whitelisted solely to `python -m tools.aequitas_gate_linter` / `museintelligence.gates` in read-only sandbox mode).
- **Permissions.** Deny `["read"]` on `["/**/.env","/**/credentials*"]`; allow `["read"]` on `["/**"]`; deny `["write"]` on `["/**"]`.
- **May NEVER.** Auto-pass MANUAL gates D2 or E3; self-certify or waive a failed gate; mutate `data/quarantine.json` directly (quarantine writes are executed deterministically by AequitasGateMiddleware / parent `quarantine.py`); use an LLM judge (RubricMiddleware) to replace deterministic checks.

### 2.7 render — Act

- **Purpose.** Render markdown briefings, wiki pages, and quarantine views solely from already-gated claims (PASS plus human sign-off where required), preserving ICD203 canonical format and inline source citations.
- **Inputs.** Gated envelope/claim IDs (each verified to carry passing gate status and provenance hash), target template/output path.
- **Outputs** (`response_format=RenderReport`, JSON): `output_path`, `output_sha256`, `source_ids_cited[]`, `epistemic_tags_used[]`, `quarantined_omitted[]`.
- **Tools.** `FilesystemMiddleware(tools=["read_file","write_file","edit_file","ls"])`.
- **Permissions.** Allow `["read"]` on `["/data/envelopes/**","/data/registry.json","/data/quarantine.json","/templates/**"]`; allow `["write"]` on `["/data/renderings/**","/wiki/**"]` (paired with `interrupt_on` / `mode="interrupt"` before final publish); deny `["read","write"]` on `["/**"]`.
- **May NEVER.** Render un-gated, quarantined, or INCOMPLETE_PROVENANCE claims; upgrade SOURCE_REPORTED or GENERATED_ANALYSIS to VERIFIED_FACT (any such upgrade is forbidden without a recorded Gate E3 human review); present SENTIMENT_ONLY market data as factual event evidence; push to GitHub or publish to WordPress (parent-only human-gated actions).

### 2.8 Context mode & async

`mode="isolated"` is the mandatory default — all five subagents, receiving only the delegated TaskToolSchema description, so intermediate tool bloat and raw transcripts stay out of parent evidentiary state. `mode="fork"` is prohibited by default (>=0.7.13, replays parent history, inherits parent custom middleware) — disabled for all five to preserve strict context quarantine. AsyncSubAgentMiddleware is deferred/optional — not enabled in Phase 1–3 local/CLI execution; if deployed on a multi-worker Agent Protocol server in Phase 3+, any AsyncSubAgent MUST register its own AequitasGateMiddleware and ProvenanceMiddleware inside its remote `graph_id`, because remote graphs do not inherit parent `state_schema` or `middleware=`.

---

## 3. Middleware stack (three layers)

### 3.1 Three-layer stack

Top: **AEQUITAS Governance Ceiling** (Rank 1 Human Policy > Rank 2 AGENTS.md > Rank 3 AEQUITAS Gate) — external and non-overridable. Middle: **Deep Agents Harness** (`create_deep_agent()` in `deepagents/graph.py`). Below: **LangChain Agent Loop** (`langchain.agents.create_agent()`) — chat model Qwen/Qwen2.5-7B-Instruct via vLLM/HF, tools, hooks. Bottom: **LangGraph Runtime** (CompiledStateGraph, `recursion_limit=9999`) — DeltaChannel state, Checkpointer (required for HITL), Interrupts.

### 3.2 Exact assembly order (Core → Caller Merge → Tail)

1. **FilesystemMiddleware** (+ FilesystemPermission) — Protected Core.
2. **SubAgentMiddleware** (task tool; general-purpose disabled; 5 TaskContracts) — Protected Core.
3. **_ParentNotifierMiddleware** — Protected Core.
4. **SummarizationMiddleware** (compaction; preserves provenance refs) — Protected Core.
5. **PatchToolCallsMiddleware** (repairs interrupted/cancelled calls) — Protected Core.
6. **[Optional AsyncSubAgentMiddleware]** — Protected Core (deferred, §2.8).
7. **TodoListMiddleware** (opt-in from `langchain.agents.middleware`) — Caller Merge Slot.
8. **ProvenanceMiddleware** (MuseIntelligence — source registration) — Caller Merge Slot.
9. **AequitasGateMiddleware** (MuseIntelligence — 18 gates + 6 triggers) — Caller Merge Slot.
10. **Neo4jContextMiddleware** (MuseIntelligence — Spatial SVG repo map) — Caller Merge Slot.
11. **HarnessProfile extras** — Tail.
12. **SkillsMiddleware** (optional, read-only `/skills/`) — Tail.
13. **Prompt Caching** (Anthropic/Bedrock/Fireworks — no-ops for Qwen) — Tail.
14. **MemoryMiddleware** (AGENTS.md — read-only `/memories/AGENTS.md`) — Tail.
15. **HumanInTheLoopMiddleware** (Gates D2 and E3 via `interrupt_on` + filesystem) — Tail.
16. **UnsupportedContentMiddleware** — Tail.
17. **ModelRefusalMiddleware** — Tail.
18. **Excluded-tool filtering** (`HarnessProfile.excluded_tools`) — Tail.

Caller `middleware=` entries with a matching `.name` replace the core entry in place; new middleware inserts AFTER the core and BEFORE profile extras, SkillsMiddleware, caching, MemoryMiddleware, HumanInTheLoopMiddleware, UnsupportedContentMiddleware, ModelRefusalMiddleware, and excluded_tools.

### 3.3 AequitasGateMiddleware (slot #9)

Immediately after ProvenanceMiddleware and before HumanInTheLoopMiddleware (#15). Hooks:

- **`before_agent`** verifies build-time invariants — the deepagents commit SHA and the Qwen/Qwen2.5-7B-Instruct commit SHA are pinned 40-hex SHAs (not branches/tags), `GeneralPurposeSubagentProfile` is disabled, and every delegated subagent has a valid TaskContract.
- **`wrap_tool_call` / `awrap_tool_call`:**
  1. **Contract enforcement** — on `task` calls, validates `subagent_type` against the five-agent registry and confirms TaskContract fields are present in the description.
  2. **Write interdiction** — on `write_file` / `edit_file` / `delete` or MCP mutation tools, verifies the payload passed ProvenanceMiddleware and triggers no interdiction rule; any un-gated write fails closed and routes to `museintelligence/quarantine.py`.
  3. **Subagent report gating** — on `task` return (ToolMessage), parses the child's JSON `structured_response` (or text fallback), enforces `epistemic_tag="GENERATED_ANALYSIS"` (rejecting any subagent attempt to emit VERIFIED_FACT), runs the six interdiction triggers plus `museintelligence/gates.py`, and if any check fails quarantines the report (`data/quarantine.json`) and returns a quarantine notice rather than raw un-gated claims.
  4. **TOOL-MKT-01 containment** — forces `epistemic_tag="SENTIMENT_ONLY"`, `graph_mutation_authorized=false`, `human_review_required=true`, `confidence_weight=0.0` (`museintelligence/market.py`).
- **`after_agent`** runs final 18-gate validation before output leaves the graph.

### 3.4 ProvenanceMiddleware (slot #8)

Before AequitasGateMiddleware on tool outputs and before SkillsMiddleware / caching / MemoryMiddleware. Hooks (`AgentMiddleware`): `wrap_tool_call` / `awrap_tool_call` intercepts every tool result (built-in and custom/MCP such as TOOL-GH-01, TOOL-MKT-01, TOOL-OSINT-DOC-01); extracts or requires `{source_id, source_locator, retrieval_timestamp}` (UTC ISO-8601); computes RFC 8785 canonical JSON + SHA-256 via `museintelligence/provenance.py`; records provenance entries into a thread-scoped PrivateStateAttr / custom DeepAgentState channel (list-append reducer so parallel `task()` calls never raise InvalidUpdateError). If any of the three fields is missing, the tool result is tagged INCOMPLETE_PROVENANCE and flagged for AequitasGateMiddleware interdiction before the LLM or parent state consumes it.

### 3.5 Neo4jContextMiddleware (slot #10)

Before Anthropic/Bedrock prompt-caching / MemoryMiddleware so prompt-cache prefix ordering rules are respected. Hooks: `wrap_model_call` / `awrap_model_call` injects a read-only Spatial-mode context block: (1) a `navigation_suitability=0` header (the map is for orientation, never navigation or causal inference); (2) a deterministic repository-map SVG (Phase 1–3: generated statically from repository files/claims; Phase 4 only if Human Supervisor requests: from a read-only Neo4j subgraph query); (3) a machine-readable node/edge JSON list (Repository, Module, File, Claim, Source, Gate, Tool; CONTAINS, DEPENDS_ON, PROVENANCE, GATED_BY, USES). Mutation lock: it never opens a read-write Neo4j session; the Neo4j Cypher migration is built (AGENTS.md §17, Phase 4; app repo commit c74c64b, 2026-11-28).

### 3.6 Subagent middleware non-inheritance rule

In `middleware/subagents.py` (`create_sub_agent`, lines 404–440), isolated SubAgent graphs are compiled with `create_agent(..., middleware=middleware)` using ONLY `spec.get("middleware", [])`, HumanInTheLoopMiddleware (if `interrupt_on` is set), and UnsupportedContentMiddleware. They do NOT inherit the main agent's `middleware=` (ProvenanceMiddleware, AequitasGateMiddleware). Therefore the MuseIntelligence builder factory MUST inject `[ProvenanceMiddleware(), AequitasGateMiddleware(role=spec["name"])]` into every declarative SubAgent spec (and omit Neo4jContextMiddleware from non-orienting subagents to keep child prompts minimal).

---

## 4. Orchestration layer, backends & tool mapping

### 4.1 CompiledStateGraph, checkpointing, streaming & DeepAgentState

Calling `create_deep_agent(...)` returns a LangGraph CompiledStateGraph configured with `recursion_limit=9999`. State (DeepAgentState) uses DeltaChannel on `messages` for linear checkpoint growth; MuseIntelligence subclasses DeepAgentState as MuseAgentState to carry `provenance_records`, `gate_verdicts`, and `quarantine_events` with append reducers. **Checkpointer (required):** HumanInTheLoopMiddleware requires a LangGraph Checkpointer (SQLite/Postgres in production, InMemorySaver in tests) to pause at Gates D2/E3 and resume via `Command(resume={"decisions": [...]})` with the same `thread_id`. **Streaming & auditability (>=0.7.33/0.7.36):** `stream_events(..., version="v3")` exposes `stream.subagents`; every subagent run carries `lc_agent_name` and `lc_subagent_tool_call_id` metadata, and the parent ToolMessage `.artifact` carries `checkpoint_ns`.

### 4.2 CompositeBackend routing & FilesystemPermission boundary

Pass direct backend instances (never deprecated factory callables): **Default (`/`)** — `StateBackend()` keeps ephemeral `/large_tool_results/` (above 20,000 tokens / 80,000 chars) and `/conversation_history/` (from SummarizationMiddleware) out of the Git working tree; **Workspace (`/workspace/`)** — `FilesystemBackend(root_dir=<repo_root>, virtual_mode=True)` sandboxes paths against `..`, `~`, and symlink escape; **Read-Only Governance (`/memories/`)** — `FilesystemBackend(root_dir=<repo_root>, virtual_mode=True)` or `StoreBackend(namespace=...)` paired with `FilesystemPermission(operations=["write"], paths=["/memories/**"], mode="deny")` so AGENTS.md cannot be edited. **Defence-in-depth:** because FilesystemPermission only guards built-in filesystem tools and `offload_binary_content` does not persist on StateBackend, wrap disk backends in a custom `PolicyWrapper(BackendProtocol)` plus AequitasGateMiddleware to enforce identical prefix protections even for custom/MCP tools. Every FilesystemPermission policy MUST end with an explicit catch-all deny (permissive default, first-match-wins).

### 4.3 Deep Agents built-in tools vs MuseIntelligence OBSERVE & verification tools

| Tool | Layer | OODA | Notes |
| --- | --- | --- | --- |
| `write_todos` | TodoListMiddleware (opt-in >=0.7.0) | Decide | Breaks multi-step tasks into pending/in_progress/completed steps. `read_todos` is UNVERIFIED in 0.7.41 (not re-verified under the 0.7.42 baseline). |
| `ls`, `read_file`, `glob`, `grep` | FilesystemMiddleware | Observe/Orient | Read-only inspection. `read_file` paginated (`DEFAULT_READ_OFFSET=0`, `DEFAULT_READ_LIMIT=100`); `grep` literal-only (`GREP_LINE_CHAR_LIMIT=2000`). |
| `write_file`, `edit_file` | FilesystemMiddleware | Act | Restricted to render (`/data/renderings/**`, `/wiki/**`) and research (`/data/documents/notes/**` `write_file` only), gated by AequitasGateMiddleware + HITL. Parallel mutations to the same path in one turn are rejected. |
| `delete` | FilesystemMiddleware (>=0.7.0) | — | PROHIBITED. Hidden/disabled for all subagents via `FilesystemMiddleware(tools=[...])` and denied by FilesystemPermission. |
| `execute` | SandboxBackendProtocol | Decide/Orient | NEVER on host (LocalShellBackend prohibited). Only in an isolated sandbox container for gate (linter only) and graph (read-only query wrapper). Hidden automatically on non-sandbox backends. |
| `task` | SubAgentMiddleware | Act/Delegate | Parent orchestrator only. Invokes the five registered SubAgent specs (`mode="isolated"`). Blocked in forked contexts. |
| `compact_conversation` | SummarizationMiddleware | Orient/Context | Optional explicit compaction (~50% trigger threshold). Preserves raw messages in state and archives transcripts to `/conversation_history/`. |
| TOOL-OSINT-DOC-01 | OBSERVE | Observe | Document ingestion (ingest). Every output registered by ProvenanceMiddleware. |
| TOOL-GEO-01 | OBSERVE | Observe | Geospatial/theater observation (research). Spatial mode coordinates only (`navigation_suitability=0`). |
| TOOL-GH-01 | `tools/github_call.py` / `museintelligence/github.py` | Observe/Verify | Commit-anchor verifier (`pin_commit_sha`, `verify_ref`). Enforces Gate A3: 40-hex commit SHAs only; rejects branches/tags. |
| TOOL-CHAIN-01 | OBSERVE | Observe | On-chain / Proof-of-Reserve attestation observer (research; Phase 4 Neo4j Cypher migration built @ c74c64b). |
| TOOL-SENSOR-01 | OBSERVE | Observe | Telemetry/sensor observation (research). Registered with provenance before use. |
| TOOL-MKT-01 | `museintelligence/market.py` + `templates/06_market_sentiment_envelope.json` | Observe | Market-signal tool, strictly SENTIMENT_ONLY (`confidence_weight=0.0`, `graph_mutation_authorized=false`). |
| MCPAdapter | `langchain[mcp]` | Observe/Serve | Connects `museintelligence/server.py` (or approved external MCP servers) as LangChain tools, wrapped by ProvenanceMiddleware and AequitasGateMiddleware. |

Note: `libs/deepagents/deepagents/_tools.py` could not be verified and is UNVERIFIED; built-in tool definitions are grounded in `middleware/filesystem.py` and `middleware/subagents.py`.

### 4.4 MCP adapter — museintelligence/server.py

The MCP access path is Agent → AEQUITAS & Provenance Gate → MCP Access Layer (`museintelligence/server.py` + MCPAdapter) → Repository Layer (39 files @ `01d10f8` + the companion library). The server exposes TOOL-GH-01, TOOL-MKT-01, TOOL-OSINT-DOC-01, TOOL-GEO-01, TOOL-CHAIN-01, and TOOL-SENSOR-01 as LangChain tools. Every MCP tool call passes through ProvenanceMiddleware (source registration) and AequitasGateMiddleware (contract enforcement, write interdiction, report gating). External publishing (Git push, WordPress post updates, Phase 4 Neo4j writes if authorised) remains a gated parent/human-signed action — never executed by a subagent.

---

## 5. OODA execution loop (Capture → Analyze → Strategize → Execute)

### 5.1 Observe (Capture)

The parent receives a user request and breaks down steps (`TodoListMiddleware.write_todos`); it delegates via `task(subagent_type="ingest", ...)` and/or `task(subagent_type="research", ...)`. Ingest reads `/data/documents/**` (`ls`, `read_file`, TOOL-OSINT-DOC-01, TOOL-GH-01), rejects .pdf (until Phase 3), and computes RFC 8785 + SHA-256 (`museintelligence/provenance.py`). Research queries external sources/GitHub via TOOL-GH-01 (40-hex SHA pinned) and/or market signals via TOOL-MKT-01 (SENTIMENT_ONLY). Inside each subagent, ProvenanceMiddleware attaches `{source_id, source_locator, retrieval_timestamp}` and AequitasGateMiddleware checks triggers; the subagent returns a single GENERATED_ANALYSIS JSON report (ToolMessage).

### 5.2 Orient (Analyze)

MemoryMiddleware has loaded read-only AGENTS.md (Tier 2) into parent context. The parent delegates to `task(subagent_type="graph", ...)`, which reads repository/envelope state and produces a deterministic Spatial-mode SVG plus a structured node/edge list (`navigation_suitability=0`). Neo4jContextMiddleware injects that Spatial-mode context into the parent model call. Convergent-mode check: claims from distinct source types (OSINT, MARKET, CHAIN, GENERATED) remain separate nodes — never merged.

### 5.3 Decide (Strategize)

The parent delegates to `task(subagent_type="gate", ...)`, which executes `tools/aequitas_gate_linter.py` (read-only sandbox execute) and verifies all six interdiction triggers plus the automated gates. AequitasGateMiddleware inspects the verdict — if any automated gate fails or any trigger fires, the claim/report is routed to `museintelligence/quarantine.py` (`data/quarantine.json`, `quarantine.md`) and halted; the parent cannot pass it to render. If automated gates pass, HumanInTheLoopMiddleware (`interrupt_on` / `mode="interrupt"`) pauses for MANUAL Gates D2 (context vs authorisation separation) and E3 (human sign-off); LangGraph checkpoints state and pauses; the Human Supervisor reviews and resumes via `Command(resume={"decisions": [{"type": "approve" | "edit" | "reject"}]})`; PatchToolCallsMiddleware cleans up rejected/dangling tool calls.

### 5.4 Act (Execute)

Only after PASS plus Human Supervisor approval (D2/E3), the parent delegates to `task(subagent_type="render", ...)` with gated claim IDs; render writes ICD203 markdown/wiki artifacts to `/data/renderings/**` or `/wiki/**` (`write_file`/`edit_file`), which again pass AequitasGateMiddleware and HumanInTheLoopMiddleware. External publishing (Git push, WordPress post updates, Phase 4 Neo4j writes if authorised) remains a gated parent/human-signed action — never executed by a subagent.

---

## 6. Provenance, epistemic & gating rules for subagent reports

1. **Epistemic tagging invariant.** Every source extraction is SOURCE_REPORTED; every LLM-synthesised output and every subagent report defaults to GENERATED_ANALYSIS until gated. No subagent and no model ever assigns VERIFIED_FACT — promotion to VERIFIED_FACT is forbidden without explicit Human Supervisor review at Gate E3.
2. **Required provenance triad.** Every source object, tool output, and subagent claim MUST carry `source_id`, a stable `source_locator`, and a UTC `retrieval_timestamp`; missing any fires INCOMPLETE_PROVENANCE and fails/quarantines immediately.
3. **Six deterministic interdiction triggers** (enforced in AequitasGateMiddleware and `museintelligence/gates.py`): INCOMPLETE_PROVENANCE; SIMILARITY_IS_NOT_CORROBORATION (semantic/vector similarity cannot merge nodes or serve as independent corroboration); MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE (TOOL-MKT-01/prediction-market data cannot substantiate real-world events or graph mutations); GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE (model summaries — SummarizationMiddleware output or subagent prose — cannot be cited as primary source evidence; every such summary is tagged GENERATED_ANALYSIS); PROHIBITED_CAUSAL_RELATIONSHIP (any asserted causal edge between claims/events is blocked); SILENT_EPISTEMIC_UPGRADE (any attempt to promote SOURCE_REPORTED or GENERATED_ANALYSIS to VERIFIED_FACT without a recorded Gate E3 human review fails closed). **Quarantine rule:** any trigger firing inside a subagent halts that subagent; AequitasGateMiddleware writes a quarantine record (`museintelligence/quarantine.py` → `data/quarantine.json`) and blocks the parent from consuming the quarantined report.
4. **Canonicalisation & integrity.** All claim/envelope payloads are canonicalised per RFC 8785 before SHA-256 hashing (`museintelligence/provenance.py`); a hash mismatch invalidates the claim and triggers quarantine.
5. **Immutable commit-SHA pinning (TOOL-GH-01 / Gate A3).** External code (deepagents — pin candidate `bbda2294c784600b507551eb7858d42de44b75d8` (0.7.42 release commit; CANDIDATE — to be re-verified at install time via TOOL-GH-01)) and model weights (Qwen/Qwen2.5-7B-Instruct — pin candidate `a09a35458c702b33eeacc393d103063234e8bc28`, Hugging Face API, awaiting Human Supervisor approval) are resolved via `pin_commit_sha` and verified via `verify_ref`; floating branches (`main`) or tags are refused.
6. **Market/sentiment containment (TOOL-MKT-01).** Conforms to `templates/06_market_sentiment_envelope.json` — `epistemic_tag="SENTIMENT_ONLY"`, `graph_mutation_authorized=false`, `human_review_required=true`, `confidence_weight=0.0`.
7. **Summarisation safety (SummarizationMiddleware).** When it compacts history at 85% `max_input_tokens` (or 170,000 tokens fallback), it MUST NOT strip provenance IDs from active working state; compacted summaries are tagged GENERATED_ANALYSIS and raw messages remain archived.

---

## 7. File-by-file & MCP mapping across the 39 files (01d10f8)

Baseline: `museintelligence-app` @ `01d10f8` (full SHA `01d10f88c28c7d68b31e60ca2de79ec7994320af`). All 39 paths and sizes were verified against the live GitHub API tree at build time. Access: R = read, W = write, — = no access. "Phase" is the roadmap phase in which the file is built or first used; Phase 2+ artifacts are listed after the table.

| File | Size (bytes) | Owner agent / middleware | Access | MCP / tool surface | Phase |
| --- | --- | --- | --- | --- | --- |
| .github/workflows/gates.yml | 991 | gate / AequitasGateMiddleware (CI) | R | Runs `tools/aequitas_gate_linter.py` on push | 1 |
| .gitignore | 265 | parent | R | — | 1 |
| AGENTS.md | 203,998 | parent / MemoryMiddleware (read-only) | R | Tier 2 constitution; loaded read-only in Orient | 1 |
| LICENSE | 11,349 | parent | R | Apache 2.0 | 1 |
| README.md | 5,697 | render | R | — | 1 |
| ROADMAP.md | 4,224 | render | R | Phase 1–4 plan | 1 |
| config.example.yaml | 706 | parent / model | R | Model config (Phase 3: pinned Qwen SHA) | 1 (3) |
| data/documents/.gitkeep | 0 | ingest | — | Marks the ingest input directory | 1 |
| data/envelopes/.gitkeep | 0 | ingest / render | — | Marks the envelope directory | 1 |
| data/quarantine.json | 1,030 | gate / AequitasGateMiddleware | R (gate writes via parent quarantine.py only) | Quarantine records | 1 |
| data/registry.json | 619 | ingest | R | Source registry (2 sources) | 1 |
| data/renderings/museintelligence-icd203-gemini-spec.md | 15,200 | render | R | Full 15-section app spec (SRC-GEMINI-ICD203-2026-11-23) | 1 |
| data/renderings/museintelligence-icd203-gemini.md | 2,965 | render | R | Short stored Gemini rendering (62 lines) | 1 |
| docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md | 35,648 | render | R | AEQUITAS arXiv paper (17 sections) | 1 |
| docs/crypto-policy-tracker-arxiv-paper.md | 35,753 | render | R | Crypto policy tracker arXiv paper | 1 |
| docs/jessrsd-repository-mcp-map.svg | 26,923 | graph / Neo4jContextMiddleware | R | Dark theater repo map (35 files @ 1ff8027) | 1 |
| docs/langchain_deep_agents_subagents.md | 35,868 | parent (proposal) | R | Integration proposal (post 18296) | 1 |
| docs/repository-mcp-map-gemini-review.md | 6,568 | render | R | Gemini architecture review (verbatim, accuracy-noted) | 1 |
| docs/repository-mcp-map.svg | 24,166 | graph / Neo4jContextMiddleware | R | Repo map (33 files @ 9a70e91) | 1 |
| docs/wordpress-posts.md | 13,689,381 | ingest (scrape) | R | 577-post scrape snapshot, 2023-12-22–2026-11-25 (see note) | 1 |
| examples/market_envelope_example.json | 565 | research (TOOL-MKT-01) | R | Market envelope example (SENTIMENT_ONLY) | 1 |
| museintelligence/__init__.py | 677 | parent | R | Package init | 1 |
| museintelligence/__main__.py | 2,502 | parent | R | CLI (--serve, --check, --strict, --version) | 1 |
| museintelligence/gates.py | 3,316 | gate / AequitasGateMiddleware | R | Gate predicates (18 gates + 6 triggers) | 1 |
| museintelligence/github.py | 3,111 | ingest / research (TOOL-GH-01) | R | GitHub anchor facade (fetch_bytes_at_sha, 40-hex only) | 1 |
| museintelligence/ingest.py | 5,037 | ingest | R | Document ingest (.md/.txt/.json; .pdf refused until Phase 3) | 1 (3) |
| museintelligence/market.py | 6,223 | research (TOOL-MKT-01) | R | Market guard (SENTIMENT_ONLY, confidence_weight 0.0) | 1 |
| museintelligence/model.py | 10,351 | parent / model | R | Lazy Qwen backend (loads only at a pinned 40-hex SHA) | 1 (3) |
| museintelligence/provenance.py | 7,740 | ProvenanceMiddleware | R | RFC 8785 + SHA-256, provenance triad | 1 |
| museintelligence/quarantine.py | 8,918 | gate / AequitasGateMiddleware | R (writes via parent only) | Quarantine records (data/quarantine.json) | 1 |
| museintelligence/render.py | 6,443 | render | R | Markdown/wiki rendering from gated claims | 1 |
| museintelligence/server.py | 23,714 | MCPAdapter | R/W (serves) | MCP access layer (TOOL-GH-01, TOOL-MKT-01, OBSERVE tools) | 1 |
| quarantine.md | 966 | gate | R | Quarantine view (decision_rationale, human_review_required) | 1 |
| templates/06_market_sentiment_envelope.json | 4,639 | research (TOOL-MKT-01) | R | Market envelope JSON Schema (draft 2020-12) | 1 |
| tests/__init__.py | 56 | gate | R | Test package init | 1 |
| tests/test_museintelligence.py | 13,032 | gate | R | 38 tests (all pass) | 1 |
| tools/aequitas_gate_linter.py | 40,894 | gate / AequitasGateMiddleware | R | 18-gate linter CLI (16 pass / 0 fail / 2 manual) | 1 |
| tools/github_call.py | 10,214 | ingest / research (TOOL-GH-01) | R | TOOL-GH-01 implementation (pin/verify/fetch/hash) | 1 |
| wiki/index.md | 29,616 | render | R/W (render writes) | Wiki index, Nov 23–25 2026 | 1 |

**Notes on §7.**

- **WordPress scrape (577 vs 580).** `docs/wordpress-posts.md` is the 577-post scrape (2023-12-22–2026-11-25). The library was re-scraped on 2026-11-27 and is now at **580 posts** (retrieval 2026-11-27T16:42:05Z). Do not present 577 as the current count; 577 is the snapshot date, and the app-repo scrape file predates the re-scrape.
- **Companion library.** The companion `museintelligence-library` holds the 580-post corpus and `MODEL_CONTEXT_PROTOCOL.md`. Its HEAD at build time is `e274753` (2026-11-28T14:26:13Z, "Fix Gemini 4 Hydrogen code-review findings"). The commit `9f3c618` is the MODEL_CONTEXT_PROTOCOL commit, not the current library HEAD.
- **Repo HEAD has moved.** This document anchors to the `01d10f8` / 39-file baseline. The app repo HEAD at build time is `ce4a92d` (2026-11-28, "Continue svg_mcp throughout readme file" — README.md updated to embed the post-quantum map), 40 files. The post-quantum SVG (`docs/jessrsd-post-quantum-repository-mcp-map.svg`) was added after the baseline at `9b3b525` (2026-11-28T14:36:33Z). Per the design, the post-quantum SVG is NOT added to this 39-file inventory.
- **Planned Phase 2+ artifacts (not in `01d10f8`).** `agents.md` (this deliverable, repo root, Tier 4 runtime spec); `docs/repository-mcp-roadmap.svg` (Deliverable B, the time-ordered road map); the companion `museintelligence-library` (`MODEL_CONTEXT_PROTOCOL.md`).

---

## 8. Acceptance criteria — 18-gate checklist & Deep Agents verification checks

### 8.1 The 18-gate AEQUITAS checklist

All artifacts produced or touched by Deep Agents MUST pass `tools/aequitas_gate_linter.py` (baseline 16 PASS / 0 FAIL / 2 MANUAL). The 18 gate IDs and predicates below were verified against the linter source at build time (`SRC-LINTER-2026-11-28`).

| Gate | Name | Status |
| --- | --- | --- |
| A1 | Immutable Identifiers | Automated — every source object carries `source_id`, `source_locator`, `retrieval_timestamp` (UTC). |
| A2 | Deterministic Canonicalization (RFC 8785) | Automated — no duplicate keys; canonical serialisation is stable. |
| A3 | Pinned Dependencies | Automated — external GitHub/Hugging Face references are pinned to immutable 40-hex commit SHAs (TOOL-GH-01); floating branches/tags refused. |
| A4 | Source Decomposition | Automated (heuristic) — a single node never merges claims from two decomposition classes. |
| B1 | No Silent Upgrades | Automated — no unauthorised promotion to VERIFIED_FACT (descriptive/prohibiting mentions excluded). |
| B2 | Market & Oracle Containment | Automated — market envelopes are SENTIMENT_ONLY, `graph_mutation_authorized=false`, `human_review_required=true`, `confidence_weight=0.0`. |
| B3 | OCR & Schema Hygiene | Automated — zero corrupted tokens in Markdown/Cypher payloads. |
| B4 | Summary Isolation | Automated (heuristic) — summaries are labelled GENERATED_ANALYSIS and never substituted for verbatim source passages. |
| C1 | Zero Autonomous Mutations | Automated — `graph_mutation_authorized` is never true in automated scripts. |
| C2 | Non-Causal Edges Only | Automated — causal predicates (CONTROLS, OWNS, FINANCES, EXECUTES_C2) are absent as relationship types. |
| C3 | Spatial Non-Navigability | Automated — GeoJSON uses [longitude, latitude] order, `navigation_suitability: 0`, `live_tracking: false`. |
| C4 | Visual Grammar Alignment | Automated (heuristic) — unverified claims render as RED_HOLLOW nodes; SOLID_MARKERS only with human-reviewed provenance. |
| D1 | No Skill Smells | Automated (heuristic) — no rationalisation loopholes that let an agent skip verification. |
| D2 | Context vs. Authorization Separation | MANUAL — confirmed by human review, never automated (HumanInTheLoopMiddleware interrupt). |
| D3 | Air-Gap & Telemetry Safety | Automated (heuristic) — no unauthorised outbound API calls in local execution. |
| E1 | Deterministic Routing | Automated — incomplete provenance routes to quarantine.md / pending_review.md. |
| E2 | Audit Trail Completeness | Automated — every quarantined item includes a `decision_rationale` placeholder and `human_review_required: true`. |
| E3 | Human Sign-Off | MANUAL — human sign-off before any VERIFIED_FACT assignment, graph mutation, or external publish (HumanInTheLoopMiddleware interrupt). |

**Verified gate IDs.** Gate A3 (PASS/FAIL) — immutable 40-hex commit-SHA pinning via TOOL-GH-01 (deepagents package + Qwen weights). Gate D2 (MANUAL) — context-vs-authorisation separation, confirmed by human review, never automated (HumanInTheLoopMiddleware interrupt). Gate E3 (MANUAL) — human sign-off before any VERIFIED_FACT assignment, graph mutation, or external publish (HumanInTheLoopMiddleware interrupt).

### 8.2 Deep Agents-specific verification checks (10)

1. **Pinned harness SHA (Gate A3).** deepagents installed/verified at an immutable 40-hex commit SHA via TOOL-GH-01. Candidate `bbda2294c784600b507551eb7858d42de44b75d8` (0.7.42 release commit; CANDIDATE — re-verify via TOOL-GH-01 at install time). The superseded 0.7.41 pin candidate `87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a` was verified to exist at build time via the authenticated GitHub connector (the unauthenticated TOOL-GH-01 path was rate-limited at build time); do not use it as the pin.
2. **Pinned open-weights model SHA (Gate A3).** Qwen/Qwen2.5-7B-Instruct loaded strictly by a pinned Hugging Face commit SHA (`museintelligence/model.py`). Candidate `a09a35458c702b33eeacc393d103063234e8bc28` (Hugging Face API, verified at build time) — NOT applied; needs Human Supervisor approval.
3. **No uncontracted general-purpose worker.** `GeneralPurposeSubagentProfile(enabled=False)` verified in graph construction; the `task` tool exposes only {ingest, render, gate, graph, research}.
4. **Isolated mode & middleware parity.** All five subagents `mode="isolated"` (`mode="fork"` rejected) and each explicitly binds ProvenanceMiddleware + AequitasGateMiddleware.
5. **No "trust the LLM" & no LLM self-grading.** RubricMiddleware absent; no boundary relies on prompt compliance alone.
6. **Subagent report quarantine.** Every `task` ToolMessage enters as GENERATED_ANALYSIS; a missing `{source_id, source_locator, retrieval_timestamp}` or any of the six interdiction triggers routes to `data/quarantine.json` and blocks parent consumption.
7. **Filesystem & tool containment.** `delete` excluded from all subagents; `execute` absent except sandboxed gate (linter) and graph (read-only query); FilesystemPermission policies end in a catch-all deny; `/memories/AGENTS.md` write-denied; PolicyWrapper guards backend writes.
8. **HITL interrupts & recovery.** Checkpointer attached; Gates D2 and E3 trigger HumanInTheLoopMiddleware interrupts and PatchToolCallsMiddleware cleanly repairs rejected calls.
9. **Deterministic Spatial SVG.** Graph + Neo4jContextMiddleware emit identical SVG bytes for identical repository/graph state (`navigation_suitability=0`, no timestamps), and the Phase 4 Neo4j migration is built (app repo commit c74c64b, 2026-11-28; the Human Supervisor requested it).
10. **Provenance-preserving compaction.** TodoListMiddleware explicitly passed if planning is enabled (>=0.7.0), and SummarizationMiddleware preserves `provenance_records` in MuseAgentState across thread compactions.

---

## Sources and provenance

Every claim in this document traces to a source in the registry at the top (Document control / Sources). Each entry carries a `source_id`, a stable `source_locator`, a UTC `retrieval_timestamp`, a human-reviewed flag, and an epistemic tag. All entries are human-reviewed: no, and their claims are SOURCE_REPORTED. The deepagents pin candidate is now `bbda2294c784600b507551eb7858d42de44b75d8` (the 0.7.42 release commit; CANDIDATE — it MUST be re-verified via TOOL-GH-01 before the harness is installed). The superseded 0.7.41 pin candidate (`87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a`) was verified to exist at build time via the authenticated GitHub connector (`get_file_contents` at that ref returned the README blob `22c546cffc2365f7c97c2781aadb1b74eb28d2c3`); the unauthenticated TOOL-GH-01 path was rate-limited on the shared egress IP at build time. The Qwen pin candidate (`a09a35458c702b33eeacc393d103063234e8bc28`) was re-verified against the Hugging Face API at build time. The 39 file paths and sizes in §7 were verified against the live GitHub API tree @ `01d10f8` at build time. The 18 gate IDs and predicates in §8.1 were read from `tools/aequitas_gate_linter.py` at build time. No commit SHA in this document was invented. The Neo4j Cypher migration is built (Phase 4; app repo commit c74c64b, 2026-11-28). This document was written directly as the runtime operating spec; no model call was used to produce it.

### Entity index

- LangChain
- Deep Agents — the batteries-included agent harness (`langchain-ai/deepagents`, MIT)
- LangGraph — the graph runtime
- LangSmith — tracing, evaluation, deployment
- MuseIntelligence
- ICD203
- LIBERTAS // VERITAS // AEQUITAS
- Jesse Marshall (Human Supervisor)
- Unmanned_News
- Neo4j — the repository-map graph (Phase 4 migration, built @ c74c64b, 2026-11-28)
- Qwen/Qwen2.5-7B-Instruct — default runtime model (open weights, Apache 2.0)
- Hugging Face
- TOOL-GH-01 — commit-anchor verifier
- TOOL-MKT-01 — market-signal tool (SENTIMENT_ONLY)
- AEQUITAS — the 18-gate acceptance checklist
- OODA — Observe–Orient–Decide–Act
- Claude Code — the stated inspiration for Deep Agents

### Links

- [langchain-ai/deepagents — GitHub repository](https://github.com/langchain-ai/deepagents)
- [Deep Agents — LangChain documentation](https://docs.langchain.com/oss/python/deepagents/overview)
- [Qwen/Qwen2.5-7B-Instruct — model repo on Hugging Face](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct)
- [Gemini conversation — share link](https://share.gemini.google/gPK7Vf1HHMx6)
- [MuseIntelligence app — GitHub repository](https://github.com/jessrsd2025-svg/museintelligence-app)
- [MuseIntelligence library — GitHub repository](https://github.com/jessrsd2025-svg/museintelligence-library)
- [LangChain Deep Agents proposal — WordPress post 18296](https://jessrsdincyahoocom.wordpress.com/2026/11/26/museintelligence-langchain-deep-agents-subagent-orchestration/)

### Rendering notes

Source: the LangChain Deep Agents repository and documentation as read 2026-11-26, the Gemini 4 Hydrogen design of 2026-11-28, and the MuseIntelligence ICD203 app spec of 2026-11-25. The Deep Agents material in this document is a paraphrase of the repository and documentation (GENERATED_ANALYSIS), not their verbatim wording; every Deep Agents claim is SOURCE_REPORTED, never VERIFIED_FACT. The `deepagents` HEAD commit recorded here was observed at retrieval and must be re-verified at build time through TOOL-GH-01 before the harness is installed. The Neo4j Cypher migration is built (Phase 4; app repo commit c74c64b, 2026-11-28).
