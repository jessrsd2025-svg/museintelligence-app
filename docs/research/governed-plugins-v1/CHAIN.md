# CHAIN — controlled agent coordination

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Routing spine
Corpus → Rules → Runtime → Execution → Verification → Acceptance. Corpus: read-only jessrsd_svg and isolated customer evidence. Rules: ChatGPT-review and authorized policies. Runtime: authenticated dispatch. Execution: eligible chosen provider. Verification: independent Muse read-only review and Aequitas verification. Acceptance: responsible authorized human, not a model response. Unmanned_News coordinates ReadingRoom records, not technical approval. Route order is task-specific and Jesse-directed; don't assume external delivery or contact agents unintentionally.
Communications must work with zero corpus/ontology/documents. A selected provider remains intent until authenticated endpoint health and receiver acknowledgment verified.

## Proposed service contracts (not claimed implemented)
agent_discover, agent_health, agent_dispatch, agent_receive, agent_acknowledge, agent_recover, incident_report, request_workaround. These are proposed logical service interfaces, not newly declared MCP tools or existing endpoints. Discovery and policy must precede use.
Ledger states QUEUED, SENT, ACKNOWLEDGED, FAILED, TIMED_OUT, UNKNOWN; these are alternatives, not a fixed linear path. QUEUED can become SENT or FAILED. SENT may become ACKNOWLEDGED, FAILED, TIMED_OUT or UNKNOWN. UNKNOWN blocks dependent work pending attributable reconciliation. ACKNOWLEDGED confirms delivery only; execution and acceptance tracked independently. Late acknowledgments append events, do not overwrite historical timeout.

## Envelope and receipt
request_id, correlation_id, tenant_id, authenticated_sender, intended_recipient, named_operation, evidence references, payload_sha256, schema_version, scope, idempotency_key, issued_at, expiry, nonce, transport. Receipt: receipt_id, request_id, issuer/principal, event_type, UTC timestamp, payload digest, observed outcome, evidence_locator, signature or authenticated attribution method, previous receipt ID, error and recovery state. Secrets excluded. Persist append-only; verify recipient identity and request binding.
Recovery is bounded, deduplicated and within approved transport. Fresh challenge for new execution; never count recycled receipts. Five minutes max per incident, then safe fallback or standalone NOT LIVE. Customer is never the courier; show a clear alert with blocker and responsible party.

## Negative cases
Drop messages, wrong recipients, delayed/replayed acknowledgments, duplicate concurrent requests, unavailable provider, cross-tenant contamination, missing receipts, ambiguous status; verify no silent acceptance. ACC-001, PT-SYNC-001 and proposed ACC-004 NOT RUN. PC-001 applies to mediated content and proposed relations.
