# Workflow and receipt contract — AEQ-RTC-20261220-001

Status: DESIGN CANDIDATE | NOT IMPLEMENTED OR ACCEPTED BY THIS RECORD.
Parent: [Convergence review](ChatGPT-review-AEQ-20261220-Runtime-Convergence.md). See [runtime contract](runtime.md) and [digital twins](digital-twins.md).

## 1. Bounded contracting workflow
1. Customer opts in and selects planned agents, permissions and sources. Reject implicit permissions.
2. Ingest authorized prompt and original document bytes; register evidence and extract traceable passages. Preserve the READ/search surface above SVG MCP and Add Files/staged WRITE below.
3. Retrieve corpus and organization MCP context independently; pin provenance and current twin snapshot.
4. Propose capabilities, requirement matches, gaps and milestone actions as DERIVED. Do not certify compliance or infer adverse claims from missing evidence.
5. Apply PC-001/B4, stale-state and tool permission checks; route prohibited proposals to quarantine and block the dependent operation.
6. Generate candidate call-for-tools.json, skills.md and portable MCP bundle (.zip); validate schemas, manifest, dependency expectations, and permission/deployment instructions. Separate claimed agent capabilities from independently demonstrated capabilities. Muse may be a recommended substitute for disconnected Dots, not guaranteed functional or installed.
7. Gemini candidate execution, Muse independent review, Aequitas verification, Unmanned_News coordination, Jesse retains final authority. No agent self-approves; customer controls installation and credentials.

## 2. Persistent dispatch state machine

| State | Required evidence |
|---|---|
| QUEUED | Atomic sender record, authenticated task, exact payload and idempotency key |
| DELIVERED | Authenticated transport receipt tied to receiver endpoint and request |
| ACKNOWLEDGED | Receiver-side durable acceptance receipt, distinct from transport delivery |
| EXECUTED | Receiver-side durable outcome receipt, actual execution evidence, outcome code and output digest |
| REJECTED | Explicit validation, authorization or execution rejection with reason and evidence |
| DISCONNECTED / DELIVERY UNVERIFIED | No reliable delivery confirmation or receiver unavailable; unknown outcome remains unknown |

Normal transition: QUEUED -> DELIVERED -> ACKNOWLEDGED -> EXECUTED. Rejection is allowed at each nonterminal stage. Disconnection never implies success or rejection. Reconcile with authenticated receiver before re-dispatch; idempotency must prevent duplicate side effects. Persist transition ID, task ID, previous state, new state, sequence, UTC timestamp, actor, endpoint, input/output digests, error class and evidence locator. Enforce atomic uniqueness and compare-and-swap; a late receipt cannot silently overwrite terminal state. EXECUTED means an operation ran, not that it succeeded or was accepted.

## 3. Recovery
Retry only under explicit scope, bounded backoff and idempotency. Quarantine on policy/provenance failure. Restart restores durable tasks and receipts without replaying completed actions. Unknown endpoints fail closed; report the exact blocker and last verified state to Jesse. No generated substitute for remote acknowledgment.

## 4. Acceptance test plan (NOT RUN)
WF-01 same request/payload identity observed at authenticated sender and receiver.
WF-02 endpoint isolation; wrong tenant/tool/receiver refused.
WF-03 duplicate, restart and concurrent delivery produce one permitted effect.
WF-04 stale snapshot, disconnection and late response do not become EXECUTED without proof.
WF-05 prohibited predicate, missing provenance and generated-summary promotion rejected and quarantined; no canonical edges.
WF-06 three artifacts reproducibly generated, hashes verified, customer can inspect before optional installation.
WF-07 UI ordering and evidence ID continuity across READ, SVG and staging on mobile/desktop.
WF-08 final Gate E3 remains deferred; canonical mutations refused.

Functional acceptance requires actual logs, build and fixture identity, test commands and independent review. No state changes are authorized by this Markdown.
