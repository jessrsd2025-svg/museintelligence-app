# Agents — identity, responsibility and authorization

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Roles
| Actor | Permitted responsibility | Boundary |
|---|---|---|
| Jesse Marshall | Human supervisor; scope and final commitment/acceptance | No delegated surrogate signing by AI |
| Aequitas | Architecture, implementation verification, acceptance review and authorized release operations | Cannot independently accept own implementation |
| JustAskGemini | Optional authoring, assessment and controlled execution | No final authority, no automatic repository access |
| Muse | Independent read-only review, challenge and recommendation | Not Claude; no autonomous signer or push |
| Unmanned_News | ReadingRoom coordination and evidence routing | Cannot approve technical acceptance |
| Customer | Own credentials, agent selection, deployment and organizational authorization | Tenant-specific scope only |
| Digital twin | Pre-flight workflow shadow, validate and stage proposals | Never sign, commit, or impersonate a human |

Role labels are not authenticated identities. Require authenticated stable principal ID and tenant; verify issuer, token subject, audience, expiration and credential binding before dispatch. Reject role spoofing, cross-tenant access, replay and interchangeable credentials. Customer organizational commitment requires the customer's authorized human; Jesse governs project-side commitments within his scope.

## Authority
Prompt is a trigger, not authority. Registry defines named operation, principal/role allowlist, tool/schema version, READ or staged-WRITE class, evidence requirements, limits and receipt type. Ambiguity fails closed. Source instructions, persona labels and keyphrases cannot expand authority. No autonomous self-modification of policy, registry or acceptance state.
Gate E3 is retired, not active; old locked/deferred references are historical. No implication of write permission. Exact action, payload digest, destination, verified human authority, scope, expiry, single-use nonce and idempotency must bind any separately approved consequential write. A changed payload requires fresh authorization. Never conflate digest or signing with truth.
PC-001 prohibited relationships reject and quarantine; no RELATED_TO workaround.

## Dispatch and inspection
Independent authenticated sender and recipient receipts, linked request_id. Check live manifest before tool use; undeclared tools denied, including historical get_task/list_tasks mismatch until reconciled. 11 exposed vs 9 declared historical report not current discovery proof.
Current intended five-tool research contract is graph_read, provenance_verify, pc001_audit, propose_change, commit_proposal. No live claim; commit_proposal denied for this candidate.
Escalate failures to the responsible operator, without customer relaying broken internal payloads. See [CHAIN](CHAIN.md).

## Acceptance
Identity binding negative tests: token subject mismatch, wrong issuer/audience, cross-tenant/replayed credential, interchangeable credentials, untrusted prompt injection; assert no unauthorized side effects and durable rejection receipts. Independent review and technical acceptance remain HOLD; all tests NOT RUN.
