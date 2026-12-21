# Runtime — single-app services and execution boundary

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Components
Authenticated ingress → policy/trigger registry → deterministic orchestrator → tenant-isolated persistent queue → approved provider adapter → append-only execution receipt → independent verification → staged proposal. One runtime, digital twins within it, not independent autonomous deployments. SQLite WAL is a candidate persistent queue implementation, not a verified deployed canonical graph. Canonical store identity must be independently proved; projections (SVG/Markdown/JSON-LD/Turtle) convey no authority.
Queue transactions should atomically reserve idempotency keys and nonce scope, persist event/envelope and prevent concurrent duplicate execution. Use explicit timeout, lease/recovery policy and audit events. Do not retry external mutations if outcome UNKNOWN.

## Intended research tool boundary
| Tool | Class | Required result |
|---|---|---|
| graph_read | READ | Tenant-scoped graph query and evidence IDs |
| provenance_verify | READ | Original/derivative digest and locator verification receipt |
| pc001_audit | READ decision / controlled quarantine proposal | Prohibited predicate rejection; no canonical edges |
| propose_change | STAGED WRITE only | Isolated proposal, diff, preconditions, digest, status |
| commit_proposal | Consequential WRITE | Denied in this package; no verified live authorization path |

These names are reported in docs/research/agents.md. Actual discovery must match pinned schemas, manifest and authenticated provider before any call; historical 11 versus 9 discrepancy requires reconciliation. Undeclared denied. Never infer route from logical contract. READ/search lives above SVG MCP; Add Files/staged WRITE below. UI position is not authority. SVG and stage receipts carry same evidence IDs.

## Execution evidence
AgentRun(run_id, request_id, principal, tenant, model/version, transport, input_digest, start/end, outcome), AgentAction(action_id, run_id, declared_tool, arguments_digest, limits, result_digest, evidence_ref), AgentState(state_version, run_id, policy_version, previous_state_ref). Record captured stdout/stderr, exit status if exposed, tool output, actual input bytes and digest where applicable. NOT COMPUTED where evidence unavailable. Distinguish provider tool result from Aequitas native request. Enable code execution each new prompt and recheck after file staging. No fabricated stdout.
Reject unsafe/unverified intake, preserve original bytes separately, derive Markdown with locator provenance, detect malformed source, OCR/extraction gaps and stale evidence. Use PC-001 quarantine and no RELATED_TO downgrade. Gate E3 RETIRED — NOT ACTIVE; no canonical write implied. Exact human approval requirements in [agents](agents.md) remain a proposed commitment control, not an active E3 substitute.

## Acceptance
Test queue persistence across restart, concurrency/replay, tool manifest mismatch, invalid identity, PDF extraction from actual fixture, source hash mismatch, quarantine and rollback in isolated store, audit reconstruction, ontology drift. MH, RC, CONV, MCP-AT and ACC suites NOT RUN. Green CI and docs do not equal deployment or acceptance.
