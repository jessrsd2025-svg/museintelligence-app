# Runtime service contract — AEQ-RTC-20261220-001

Status: DESIGN CANDIDATE | ACTIVE DEVELOPMENT | FUNCTIONAL ACCEPTANCE HOLD.
Parent: [Convergence review](ChatGPT-review-AEQ-20261220-Runtime-Convergence.md).
Related: [research agent contracts](../research/agents.md), [situational awareness](../research/ChatGPT-review.md), [workflow contract](workflows.md), [digital twins](digital-twins.md).
Baseline retrieved: research commit 01b39c2b1ca8407d58d42921e8ddf17c32164156. Its main ancestor is fe03790bd775430c0cb27a1912da81c7e8fa0236. This specification does not attest the deployed build.

## 1. Authority and scope
Retain one standalone MuseIntelligence application and the read-only corpus. Optional ChatGPT interfaces invoke only customer-authorized capabilities. Preserve precedence: Human Policy > AGENTS.md > AEQUITAS > Task Contract > CHAIN.md > Model Preference. The historical agents.md retirement remains intact; the research contract is not an installed runtime. Existing AGENTS.md and skills.md remain unchanged. Final Gate E3 installation is DEFERRED; no canonical graph writes, autonomous signatures, commitments or contractual acceptance. A model is advisory; deterministic services enforce permissions server-side.

## 2. Service boundaries

| Service | Input | Required output / refusal |
|---|---|---|
| Orchestrator | Authenticated tenant, task, scope, requested capability, version | Validated task envelope or refusal; no self-approval |
| Twin workflow engine | Snapshot ID/version, evidence IDs, task | Version-bound proposed state or STALE_STATE |
| MCP gateway | Allowlisted endpoint/tool, payload digest, scoped principal | Read result or staged proposal with receipt; reject unconfigured tools |
| Provenance | Original bytes, source ID, locator, UTC retrieval time | Raw SHA-256 before extraction, version, page/section/chunk and extracted-text SHA-256; quarantine missing provenance |
| Receipt ledger | Authenticated sender/receiver, task and event IDs, payload digest | Durable append-only transition receipt or refusal; no local simulated remote success |
| AEQUITAS rulechain | Evidence class, predicate, scope, payload | Deterministic guard decision; reject and durably quarantine prohibited predicates |
| Acceptance harness | Pinned source, actual build, fixture manifest and run ID | Raw command/results, before/after state, failures, independent review evidence |

Existing ingestion code explicitly rejects PDFs at the inspected main baseline. Native PDF extraction, actual Muse adapter, native Gemini API access and persistent receipts are not established. Do not remove a guard merely to make a UI appear successful.

## 3. Task envelope (candidate)
Minimum typed fields: schema_version, tenant_id, request_id, actor_id, receiver_id, tool_id, operation, authorized_scope, input_sha256, snapshot_id/version (when applicable), source_ids, issued_at_utc, expiry_at_utc, nonce, policy_version. Store the exact serialized input bytes (or immutable scoped locator) associated with the digest. No credentials in the envelope or source repository; use customer-controlled secret references. Reject missing, invalid, expired, replayed, mismatched or ambiguous requests. Validate endpoint identity, tenant, operation and entitlement before every operation.

## 4. Evidence and mutation
SOURCE_REPORTED remains separate from GENERATED_ANALYSIS / DERIVED. VERIFIED_FACT requires authorized human review. PC-001 rejects CONTROLS, OWNS, FINANCES and EXECUTES_C2 where prohibited by governing policy; quarantine without RELATED_TO substitution. B4 labels generated material; similarities, market observations, summaries and simulations are not primary evidence. Canonical mutation unavailable while final Gate E3 is deferred. Future approval must bind authenticated principal, exact payload, target and operation, expiry and single-use nonce, with atomic receipts; never infer authorization from a string or UI banner.

## 5. Acceptance evidence
RT-01: actual authenticated READ discovery and invocation; denied unknown tool and cross-tenant request.
RT-02: original-byte and text hashes plus page lineage from authorized fixture; missing provenance refusal.
RT-03: PC-001 and B4 enforcement; zero canonical writes on rejection.
RT-04: persistent receiver-authenticated receipts and restart/replay tests (see workflows).
RT-05: complete customer package validation without automatic installation or access.
RT-06: exact deployed build identity, commands, exit codes, raw logs, diff and hashes, Muse review and Aequitas adjudication.

All checks NOT RUN here. This is a proposed specification, not an implementation or release approval.
