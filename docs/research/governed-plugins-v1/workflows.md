# Workflows — transitions, evidence and failure recovery

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Customer workflow
1. Customer opts in with data boundaries and chosen provider; record intent, not live connection.
2. Preflight zero-corpus health; authenticate sender/recipient and perform manifest discovery. Fail closed on mismatch.
3. Intake genuine source bytes; validate type and permissions, hash original, record source locator/time/version. Reject unsupported PDF or verify actual extraction into derivative; missing extraction is never silent success.
4. Prompt Output displays planned scope, raw extracted/derived distinction, declared tools, blockers and evidence status before questions.
5. Q&A clarifies customer identity, permitted workflows, expectations and missing evidence. No authorization inferred from prompt.
6. Recommendations follow Q&A; recommend Muse with explicit opt-out. Twin checks current source/version, freshness, policy and proposed transitions; labels findings, not decisions.
7. Generate candidate bundle from controlled customer input. Verify file hashes, schema agreement, no secret material, and isolated host discovery/execution before claiming functional readiness.
8. Independent review checks evidence; human acceptance remains separate. No automatic installation, canonical write or external commitment.

## Transition invariants
Proposed task states DRAFT → VALIDATED → STAGED → REVIEWED; REJECTED/QUARANTINED/BLOCKED possible at any stage. None permits canonical mutation. Verified human commitment requires separately authorized action bound to exact payload, target, nonce, expiry and idempotency; no active Gate E3 and no write path established by this doc.
If input, scope, policy, twin version or payload changes, invalidate dependent approvals and rerun affected checks. Duplicate staged submissions use idempotency. Rollback tests require an isolated store; do not mutate production. Append-only corrections and receipts.
PC-001: blocked predicate or missing evidence must prevent promotion. Quarantine is retention, not deletion. Source and generated analysis separate, sentiment zero graph edges. Canonical representation and digest cannot establish receipt/truth/authority.

## Failure matrix
| Condition | Action |
|---|---|
| Authorization/identity missing | Deny and record reason |
| PDF unsupported, missing locator | Refuse or quarantine; explicitly show gap |
| Provider disconnected or toggle reset | Standalone NOT LIVE / NOT RUN; bounded recovery; no synthetic execution |
| Stale twin or conflicting source | Mark STALE/CONFLICT, block dependent staging, refresh from authoritative baseline |
| Duplicate/replay | Return linked existing safe receipt or reject; do not execute twice |
| Review incomplete | HOLD; display remaining prerequisites |

## Acceptance
ACC-002 ordering and evidence grades, CONV source fixture, MH core controls, ACC-003/004 continuity, MCP-AT package installation, PC-001 and B4. All NOT RUN. See [digital twins](digital-twins.md) and [CHAIN](CHAIN.md).
