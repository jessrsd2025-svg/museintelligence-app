# Deep Agents Acceptance Report — MuseIntelligence ICD203

- **Change set:** reconciliation-build (governance reconciliation, baseline 7855740)
- **Date:** 2026-11-28
- **Human Supervisor:** Jesse Marshall
- **Baseline:** Deep Agents **0.7.42** (released 2026-11-26; pin candidate
  `bbda2294c784600b507551eb7858d42de44b75d8`, CANDIDATE). The 0.7.41
  inspection is historical; the old pin
  `87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a` is superseded.
- **Epistemic status:** SOURCE_REPORTED / GENERATED_ANALYSIS until Gate E3.
  This report records actual test-run evidence; it is not a release decision.

## 1. Verdict

**195 tests ran, 189 passed, 0 failed, 6 skipped.** The suite passes as
specified. The 6 skips are runtime-dependent specifications (see §4), not
failures. **This is NOT a production certification:** Gate D (integration
acceptance) and Gate E (human release approval) remain PENDING — the runtime
configuration (`deepagents_config.py`, `dispatch_gateway.py`) is not yet
built, the harness pin is a CANDIDATE awaiting TOOL-GH-01 re-verification,
and the Qwen pin is still UNAPPLIED (PC-007).

## 2. Run evidence

- **Command (from the reconciliation-build root):**
  `python3 -m unittest discover -s tests/acceptance/deepagents -v`
- **Environment:** Python 3.12.3, PyYAML 6.0.1. pytest, deepagents, and
  langgraph are NOT installed in this VM — the suite is stdlib `unittest`
  by design (the repo's existing suite is unittest, 38 tests).
- **Result:** `Ran 195 tests in 8.116s — OK (skipped=6)`
- **Run date:** 2026-11-28 (suite first run green after two fix rounds:
  an initial run showed 2 failures + 2 errors, all test-side bugs —
  a stale `human_supervisor` string assumption, two missing `setUp`
  methods, and a VERIFIED_FACT assertion that did not match the graph/gate
  contracts — fixed in the tests, not by weakening the contracts).

### Per-module breakdown

| Module | Ran | Passed | Skipped | Covers |
| --- | --- | --- | --- | --- |
| `test_registry.py` | 24 | 24 | 0 | Registry identity, exactly five agents, general-purpose disabled, prohibitions, six-specialist mappings, approvals |
| `test_contracts.py` | 19 | 19 | 0 | Contract binding, OODA/deliverable match, middleware binding, tools vs registry, specialists |
| `test_isolation.py` | 11 | 11 | 0 | Isolated mode, parent-secret sentinel, middleware non-inheritance, async disabled, explicit tools |
| `test_middleware.py` | 16 | 12 | 4 | MW-001–MW-008 (static) + compiled-graph specs (skipped) |
| `test_permissions.py` | 17 | 17 | 0 | No delete, catch-all deny, per-agent bounds, replace-not-merge, custom-tool whitelists |
| `test_provenance.py` | 17 | 17 | 0 | Triad, INCOMPLETE_PROVENANCE, RFC 8785/SHA-256 stability, generated lineage (PC-005) |
| `test_interdictions.py` | 15 | 15 | 0 | Six triggers, similarity ≠ corroboration, market ≠ event evidence, no silent upgrade |
| `test_pc001.py` | 15 | 15 | 0 | PC-001 fail-closed (all four causal predicates, audit fields, neutral-needs-own-evidence) |
| `test_human_approval.py` | 14 | 12 | 2 | D2/E3 MANUAL, no self-approval, hash-bound approval, replay rejection, real interrupt/resume specs (skipped) |
| `test_graph_governance.py` | 14 | 14 | 0 | No graph writes, no CAUSAL edges, spatial mode nav=0, Phase 4 UNBUILT, deterministic SVG |
| `test_ooda.py` | 8 | 8 | 0 | OODA-001–OODA-004, stateless single-report subagents, fork cannot delegate |
| `test_runtime_pinning.py` | 11 | 11 | 0 | DEP-001–DEP-007 (resolved 0.7.42 state) |
| `test_release_gate.py` | 14 | 14 | 0 | Gates A–E states, release blocked, suite completeness |
| **Total** | **195** | **189** | **6** | |

## 3. What the suite establishes (0.7.42 baseline)

- **DEP-001–DEP-007 / PC-003 RESOLVED:** baseline 0.7.42, minimum
  `>=0.7.42`, pin candidate
  `bbda2294c784600b507551eb7858d42de44b75d8` (0.7.42 release commit,
  2026-11-26T06:04:49Z, "release(deepagents): 0.7.42 (#8008)") — baseline,
  minimum and pin agree. The old pin `87f6080d…` is recorded as superseded
  and is never used as the pin in any test.
- **Pin is a CANDIDATE, not applied:** pin_status CANDIDATE; the suite
  asserts it must be re-verified via TOOL-GH-01 (pin_commit_sha /
  verify_ref) at Gate A3 before install, and never asserts it as
  applied/installed.
- **Qwen pin unchanged, still UNAPPLIED:** `a09a35458c702b33eeacc393d103063234e8bc28`
  (PC-007, OPEN) — needs Human Supervisor approval.
- **PC-001 fail-closed approved and tested:** all four prohibited causal
  predicates (CONTROLS, OWNS, FINANCES, EXECUTES_C2) →
  REJECTED_CAUSAL_PREDICATE with the full audit record; neutral predicates
  require their own provenance triad.
- **Five canonical agents confirmed** (PC-006 RESOLVED); six specialist
  roles are mappings within the five contracts; render has no specialist.
- **Verified 0.7.42 governance mechanisms tested:** isolated is the
  default (fork rejected); isolated subagents do not inherit parent
  middleware (each contract explicitly binds Provenance + AEQUITAS);
  TodoListMiddleware opt-in since v0.7; protected scaffolding (delete
  stripped via tools allowlist; `read_file` always included); permissions
  are first-match-wins with a permissive default AND a subagent's
  permissions REPLACE the parent's entirely (catch-all deny required);
  permissions do not cover custom tools / MCP / sandbox execute (PC-004
  real — PolicyWrapper/backend hooks needed separately); general-purpose
  subagent disabled (registry declaration only — the exact
  `GeneralPurposeSubagentProfile(enabled=False)` call site was NOT found
  in subagents.py and must be verified in graph.py at build time);
  subagents are stateless, return one final report; fork cannot delegate.
- **agents.md NOT rewritten:** the suite does not require agents.md to say
  0.7.42 — it still records the 0.7.41 inspection as historical.

## 4. Skipped tests (runtime-dependent specifications)

Six tests skip because deepagents/langgraph are not installed. Each is a
written specification that must run when the runtime exists:

| Test | What it specifies |
| --- | --- |
| `test_middleware.TestMiddlewareRuntime.test_compiled_graph_middleware_order` | Compiled `create_deep_agent` graph orders TodoList(7) < Provenance(8) < AequitasGate(9) < Neo4jContext(10) < Memory(14) < HITL(15) |
| `test_middleware.TestMiddlewareRuntime.test_aequitas_hooks_fire_on_tool_calls` | AequitasGateMiddleware before_agent / wrap_tool_call / after_agent hooks fire on task calls |
| `test_middleware.TestMiddlewareRuntime.test_unsupported_content_middleware_present` | UnsupportedContentMiddleware rejects/safely handles unsupported content |
| `test_middleware.TestMiddlewareRuntime.test_model_refusal_returns_notice_not_crash` | Child refusal returns a structured notice; parent refusal raises ModelRefusalError unless caught |
| `test_human_approval.TestRealInterruptResume.test_d2_interrupt_resume_cycle` | Real checkpointer-backed D2 interrupt/resume via `Command(resume=...)`; PatchToolCallsMiddleware repairs rejected calls |
| `test_human_approval.TestRealInterruptResume.test_e3_interrupt_resume_cycle` | Real checkpointer-backed E3 interrupt/resume before VERIFIED_FACT / graph mutation / publish |

These require: deepagents 0.7.42 installed at the verified pin, langgraph,
and the runtime configuration (`deepagents_config.py`,
`dispatch_gateway.py`) — Gate B, IN_PROGRESS. The historical 38-test
result in agents.md is NOT treated as proof these passed.

## 5. Findings (not failures)

- **FINDING-01 (minor, wording) — FIXED 2026-11-28 (parent):** the
  `agents/contracts/render.yaml` note read "The six-agent registry has NO
  direct render (Act) specialist." The registry is five agents (PC-006
  RESOLVED). Reworded to refer to the original six-agent proposal
  (ChatGPT's Governance Reconciliation Plan) and to state render remains
  the Act contract in the five-agent registry. No test asserts on that
  note's wording, so the suite stays green.
- **FINDING-02 (informational) — duplicate key FIXED 2026-11-28
  (parent):** the registry's `human_supervisor` field is the authority
  record (`name: Jesse Marshall`, `outside_registry: true`, authority
  list); the approving identity is also recorded per decision in
  `approvals[].approved_by`. A duplicate-key defect was found during
  validation — the file had both a string `human_supervisor: Jesse
  Marshall` (top) and a separate authority dict (lower) for the same key;
  PyYAML silently kept only the last. The two were merged into a single
  record (name + outside_registry + authority + note). Tests were updated
  to match this shape; suite stays green.
- **FINDING-03 (open):** Gate D cannot complete until the six skipped
  runtime tests run against a real 0.7.42 runtime. Gate E cannot complete
  until the harness pin is re-verified via TOOL-GH-01, the Qwen pin is
  approved (PC-007), and the Human Supervisor signs the release decision.

## 6. Release-gate status after this run

| Gate | Status | Note |
| --- | --- | --- |
| Gate A — Governance amendment | PARTIAL | PC-001 approved; five agents confirmed; PC-003 RESOLVED (0.7.42 baseline); PC-007 still OPEN |
| Gate B — Registry and runtime | IN_PROGRESS | Registry + five contracts + this suite built; runtime config not yet built |
| Gate C — AEQUITAS integration | PENDING | Six triggers, PC-001 rejection, provenance lineage, quarantine routing, 18 gates |
| Gate D — Integration acceptance | PENDING | Static suite green (189 passed); 6 runtime specs skipped pending the 0.7.42 runtime |
| Gate E — Human release approval | PENDING | Signed release decision required. **Production authorisation PENDING.** |

## Sources

- `SRC-APP-SPEC-2026-11-25` — agents.md @ 7855740 (§2, §3, §5, §6, §8).
- `SRC-REGISTRY-2026-11-28` — agents/registry.yaml (v1.0, 0.7.42 baseline).
- `SRC-0742-RECONCILIATION-2026-11-28` —
  `~/workspace/notes/deepagents-0.7.42-reconciliation.md` (0.7.42 baseline,
  pin bbda2294…, VERIFIED_FACT governance mechanisms).
- `SRC-CHATGPT-RECONCILIATION-2026-11-28` — ChatGPT reconciliation package,
  Deliverable C (acceptance-test specifications).
- `SRC-PC001-2026-11-28` — governance/PC-001-amendment.md.
- `SRC-REGISTER-2026-11-28` — governance/policy_conflict_register.md
  (PC-003 RESOLVED, PC-001 APPROVED, PC-006 RESOLVED).
