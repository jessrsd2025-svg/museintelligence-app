# Governance Reconciliation — agents.md and LangChain Deep Agents (ICD203)

- **Document class:** Governance reconciliation record
- **Baseline:** `museintelligence-app`, commit `7855740` (agents.md added)
- **Date:** 2026-11-28
- **Human Supervisor:** Jesse Marshall
- **Epistemic status:** SOURCE_REPORTED / GENERATED_ANALYSIS until Gate E3.
  The APPROVED / RESOLVED decisions recorded here ARE Human Supervisor
  decisions (2026-11-28). Everything else is a proposal awaiting
  implementation and verification.

## 1. Governing principle

Deep Agents provides execution and orchestration. MuseIntelligence ICD-203
provides authority, evidentiary standards, policy enforcement, and
accountability. Deep Agents may delegate execution, but it cannot delegate
institutional authority.

## 2. Tiering (clarified after reading agents.md)

| Rank | Tier | Document / mechanism |
| --- | --- | --- |
| 1 | Human-Approved Policy | Human Supervisor sign-off (Jesse Marshall) |
| 2 | AGENTS.md | Tier 2 governance constitution (203,998 bytes) |
| 3 | AEQUITAS Gate | Tier 3 deterministic enforcement (18 gates, 6 triggers) |
| 4 | Task Contract | agents.md §2 (per-subagent binding scope) + agents/contracts/*.yaml |
| 5 | CHAIN.md Dispatch | OODA workflow and execution routing |
| 6 | Model Preference | Model selection and inference optimisation |

agents.md (lowercase) is the Tier 4 runtime specification. It implements
AGENTS.md (Tier 2); it does not replace it. Where a Tier 4 rule conflicts
with a Tier 2 or Tier 3 rule, the higher tier wins unconditionally.

## 3. What agents.md establishes (baseline 7855740)

Six-tier precedence; Deep Agents **0.7.42 baseline** (released 2026-11-26;
pin candidate `bbda2294c784600b507551eb7858d42de44b75d8`, CANDIDATE — re-verify
via TOOL-GH-01 before install). The 0.7.41 inspection (Gemini 4 Hydrogen,
2026-11-28) is now historical; the old pin candidate
`87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a` is superseded (it is not the 0.7.42
release commit). Baseline and minimum agree: baseline 0.7.42, minimum
`>=0.7.42` (PC-003 / DEP-001–DEP-007 RESOLVED by the 0.7.42 baseline update,
2026-11-28). agents.md itself is NOT rewritten — it still records the 0.7.41
inspection as historical; the baseline update lives in the registry,
contracts, tests, and this document. Model Qwen/Qwen2.5-7B-Instruct (pin candidate
`a09a35458c702b33eeacc393d103063234e8bc28`, UNAPPLIED — needs Human Supervisor
approval); five registered isolated subagents; three Muse-specific middleware
(ProvenanceMiddleware, AequitasGateMiddleware, Neo4jContextMiddleware); 18
AEQUITAS gates and six interdiction triggers; human review at gates D2 and
E3; Neo4j Phase 4 unbuilt; 39-file baseline at `01d10f8`. It prohibits the
general-purpose subagent, autonomous VERIFIED_FACT promotion, destructive
filesystem operations, and autonomous graph mutations. The 39-file inventory
at `01d10f8` is a historical baseline, not the current manifest.

## 4. Line-by-line reconciliation matrix (agents.md, published line numbers)

| Section | Lines | Disposition |
| --- | --- | --- |
| §1 Purpose / authority / precedence | 0–54 | Preserve, with the amendment that Tier 4 cannot override Tier 2 or Tier 3, and that AEQUITAS's lower precedence rank does not mean its checks can be skipped. |
| §2 Five subagent contracts | 56–106 | Preserve. Clarify: the gate agent may execute deterministic validation, but AEQUITAS middleware stays outside its self-certification authority. |
| §3 Middleware | 108–151 | Preserve. Verify assembly order against the installed version; test all AequitasGateMiddleware hooks; preserve read-only Neo4j restriction; make the middleware non-inheritance rule a mandatory implementation test (each isolated subagent explicitly receives its own ProvenanceMiddleware and AequitasGateMiddleware). |
| §4 Orchestration / tools / backend | 153–180 | Preserve. Verify the actual checkpointer; security-test CompositeBackend / PolicyWrapper; independently enforce custom/MCP permissions (FilesystemPermission does not protect arbitrary custom tools, MCP tools, or sandbox execution). |
| §5 OODA | 182–193 | Preserve. Retain D2/E3 human interrupts and exact-scope authorisation; render must not acquire GitHub/WordPress publishing authority. |
| §6 Evidence and interdictions | 195–204 | Preserve, amend PC-001 wording (see §5). Preserve RFC 8785/SHA-256, market containment, summarisation safety. The six triggers must be evaluated on both individual tool results and returned subagent reports. |
| §7 Repository mapping | 206–254 | Preserve the 39-file inventory as a historical snapshot; update snapshot metadata and planned deliverables; generate the current inventory from the actual GitHub tree. |
| §8 Acceptance | 256–297 | Preserve the 18 AEQUITAS gates; convert the ten Deep Agents checks into automated tests. |

**AGENTS.md provisions that remain authoritative** (§2 precedence, §3 OODA,
§4 six interdictions, §5 role/boundary matrix, §6 OBSERVE tools, §8
provenance/causal restrictions, §9 open-weights runtime model, §11 rendering
conventions, §12 execution protocol, §13 eighteen acceptance gates, §14
quarantine/human adjudication, §15 governed source corpus, §17 Neo4j migration
requires human authorization): agents.md implements them; it does not replace
them.

## 5. Human Supervisor decisions (APPROVED 2026-11-28)

### 5.1 PC-001 fail-closed — APPROVED

The formal amendment is `governance/PC-001-amendment.md`. Reject and block
the original prohibited causal predicate; do NOT automatically transform it
into RELATED_TO or another accepted predicate; preserve the original assertion,
source references, provenance and rejection rationale in the audit record;
route unsupported/ambiguous relationships to quarantine or pending human
review; a neutral relationship may be independently admitted only when
supported by its own admissible evidence and provenance. Full rule and audit
fields: `governance/PC-001-amendment.md` §2–§3. Implementation (AGENTS.md §4
text edit, agents.md §2.5/§6 alignment) is a separate, reviewable change;
until it lands, the fail-closed rule governs (Tier 1 wins).

### 5.2 Five canonical agents — CONFIRMED (PC-006 RESOLVED)

The canonical registry is exactly FIVE executable subagents: ingest,
research, graph, gate, render (`agents/registry.yaml`,
MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0). The six specialist roles are
responsibility mappings within the five contracts, NOT separate subagents:
primary_source_researcher → ingest; graph_context_reader → graph;
chainlink_observer → research; provenance_auditor → gate +
ProvenanceMiddleware; contradiction_analyst → research + gate;
adversarial_critic → gate. No separate render (Act) specialist is created.

## 6. Deliverables in this change set

| File | Contents | Status |
| --- | --- | --- |
| `governance/policy_conflict_register.md` | PC-001–PC-009 (PC-001 APPROVED, PC-006 RESOLVED, 7 OPEN) | Built |
| `governance/PC-001-amendment.md` | Formal PC-001 fail-closed amendment (approved) | Built |
| `agents/registry.yaml` | Canonical five-agent registry v1.0 | Built |
| `agents/contracts/ingest.yaml` | Ingest binding task contract (Observe) | Built |
| `agents/contracts/research.yaml` | Research binding task contract (Observe) | Built |
| `agents/contracts/graph.yaml` | Graph binding task contract (Orient) | Built |
| `agents/contracts/gate.yaml` | Gate binding task contract (Decide) | Built |
| `agents/contracts/render.yaml` | Render binding task contract (Act) | Built |
| `tests/acceptance/deepagents/` | Acceptance test suite (unittest, stdlib) | Built (see §7) |
| `docs/governance-reconciliation.md` | This document | Built |
| `docs/deepagents-acceptance-report.md` | Acceptance report (test evidence) | Built — 195 tests, 189 passed, 6 skipped (2026-11-28); see §7 and the report |

## 7. Acceptance test suite

Location: `tests/acceptance/deepagents/`. Framework: Python `unittest`
(stdlib) — NOT pytest. The repo's existing suite is unittest
(`tests/test_museintelligence.py`, 38 tests, `python3 -m unittest discover
-s tests`), pytest is not installed in the VM, and deepagents/langgraph are
not installed. The suite therefore validates the registry and contracts
(YAML, loaded with PyYAML) and the governance rules via reference
implementations in `conftest.py` (the production enforcement lives in
`museintelligence/gates.py`, `tools/aequitas_gate_linter.py` and
`museintelligence/quarantine.py` — Gate C, PENDING). Runtime-dependent checks (real
LangGraph interrupt/resume, compiled-graph middleware assembly, installed
deepagents version) are written as specifications that skip gracefully with a
clear reason when the runtime is absent, so they run when the runtime is
available.

Test files: `conftest.py` (shared helpers — registry/contract loaders),
`test_registry.py` (exactly five agents, general-purpose disabled, isolated,
fork rejected, unknown agent rejected), `test_contracts.py` (required fields,
middleware binding), `test_permissions.py` (no delete, per-agent read/write
bounds), `test_provenance.py` (triad, INCOMPLETE_PROVENANCE),
`test_interdictions.py` (six triggers), `test_pc001.py` (CONTROLS, OWNS,
FINANCES, EXECUTES_C2 → REJECTED_CAUSAL_PREDICATE; neutral predicates need
their own evidence), `test_isolation.py` (isolated mode, middleware
non-inheritance, async disabled), `test_middleware.py` (MW-001–MW-008),
`test_human_approval.py` (D2/E3 MANUAL, approval bound to payload hash,
replay rejected; real interrupt/resume specified, skipped without the
runtime), `test_graph_governance.py` (no writes, no CAUSAL edges, Neo4j
Phase 4 unbuilt), `test_ooda.py` (OODA-001–OODA-004),
`test_runtime_pinning.py` (DEP-001–DEP-007; asserts the RESOLVED 0.7.42
state — baseline 0.7.42, minimum >=0.7.42, pin candidate bbda2294…; the pin
is a CANDIDATE, re-verify via TOOL-GH-01; the old 87f6080d pin is superseded
and is NOT the pin), `test_release_gate.py` (release-gate conditions).

Run: `python3 -m unittest discover -s tests/acceptance/deepagents -v`
(from the reconciliation-build root). First run 2026-11-28: `Ran 195 tests
in 8.116s — OK (skipped=6)` (189 passed, 6 runtime-dependent specs skipped:
4 compiled-graph middleware checks, 2 real D2/E3 interrupt/resume checks).
The historical 38-test result in agents.md must not be
treated as proof the new integration tests passed. `docs/deepagents-acceptance-report.md`
records the actual run evidence.

## 8. Open conflicts (from the register)

PC-002 (577 vs 580 posts), PC-004
(FilesystemPermission scope / gate `/**` read), PC-005 (provenance for
generated outputs), PC-007 (Qwen pin unapplied), PC-008 (middleware /
child-agent enforcement), PC-009 (39-file inventory vs current manifest).
PC-003 (0.7.41 vs >=0.7.42 pin) is RESOLVED by the 0.7.42 baseline update.
Full entries: `governance/policy_conflict_register.md`.

## 9. Release gates

- **Gate A — Governance amendment:** PARTIAL. PC-001 approved; five agents
  confirmed; PC-003 RESOLVED by the 0.7.42 baseline update. PC-002–PC-009
  recorded (PC-007 Qwen pin still OPEN).
- **Gate B — Registry and runtime:** IN PROGRESS. This registry + five task
  contracts. Runtime configuration (`deepagents_config.py`,
  `dispatch_gateway.py`) not yet built.
- **Gate C — AEQUITAS integration:** PENDING. All six triggers, PC-001
  rejection, provenance bound to generated lineage, quarantine routing, all
  18 gates.
- **Gate D — Integration acceptance:** PENDING. Acceptance suite, real HITL
  interrupts, permission enforcement, approval replay protection.
- **Gate E — Human release approval:** PENDING. Review manual gates (D2, E3),
  approve dependency pins, confirm policy amendments, authorise
  merge/deployment. Signed release decision required. Production
  authorization PENDING.

## 10. Final determination

Hierarchy preserve; five-agent architecture preserve; three custom middleware
preserve; PC-001 amendment approved; dependency pin reverification required;
five-agent runtime implementation tests required; production authorization
pending human approval. Overall: **Ready for controlled implementation, not
yet production-certified.** Do not rewrite the published agents.md; make
narrowly scoped amendments. Deep Agents may delegate execution, but it cannot
delegate institutional authority.

## Sources

- `SRC-APP-AGENTS-2026-11-25` — AGENTS.md @ 01d10f8 (Tier 2 constitution).
- `SRC-APP-SPEC-2026-11-25` — agents.md @ 7855740 (Tier 4 runtime spec).
- `SRC-CHATGPT-RECONCILIATION-2026-11-28` — ChatGPT, "MuseIntelligence —
  Final AGENTS.md Governance Reconciliation Package", chat
  https://chatgpt.com/c/6b0ae8e5-e2f8-83e9-b92e-2156ae41e8dc.
- `SRC-REGISTER-2026-11-28` — governance/policy_conflict_register.md.
- `SRC-PC001-2026-11-28` — governance/PC-001-amendment.md.
- `SRC-REGISTRY-2026-11-28` — agents/registry.yaml (v1.0).
