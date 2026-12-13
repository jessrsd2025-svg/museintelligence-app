# Data entry points — canonical routing and governance

**Status:** staged on PR #3; not merged or deployed. The authoritative GSA
surface is the Python standard-library HTTP server route implemented on PR #4.

## GSA entry point

- **Canonical UI and server:** `museintelligence/server.py`, route `/gsa`.
- **Workflow and transport:** `museintelligence/gsa_gate.py`.
- **Base intake validation / PC-001:** `museintelligence/gsa_intake.py`.
- **React page:** `src/pages/GsaPage.tsx` is explicitly superseded. It is a
  hand-off placeholder only; the repository has no React shell or registered
  React router. It must not be described as mounted, deployed, or as a second
  GSA intake implementation.
- **HTTP transport:** configured at runtime using `GSA_GATEWAY_URL` and
  `GSA_GATEWAY_TOKEN`. The client calls `POST /gsa/read` for reads and
  `POST /gsa/write` for writes. No endpoint or credential is hard-coded.
- **E3 signing/configuration:** `MCP_GATEWAY_SECRET` and
  `GSA_E3_APPROVER`, and `GSA_E3_APPROVER_TOKEN` are required for server-side
  manual approval. The approver token authenticates the approval action; the
  principal is an audit identity label. The gateway URL/token are required
  when a read or write is actually attempted.
  Missing configuration fails closed with an explicit error.

## Seven-field provenance contract

Every write proposal must include all seven fields:

1. `source_id`
2. `originator`
3. `domain_tags` (non-empty array)
4. `target_entities` (non-empty array)
5. `evidence_excerpt`
6. `confidence` (numeric, 0–1)
7. `classification`

The proposal also carries the stable source locator, timezone-aware retrieval
timestamp, subject, candidate predicate, object, and source-reported statement.
Missing required provenance is rejected before review.

## Gate E3 read/write boundary

- **Reads are allowed** at this data-entry point through the configured gateway;
  reads do not require E3 approval.
- **Writes are allowed only after** a human reviewer is shown the complete
  normalized payload and its SHA-256 hash, then explicitly types
  `APPROVE EXACT GSA PAYLOAD`.
- Approval is recorded server-side, HMAC-signed with `MCP_GATEWAY_SECRET`,
  bound to the exact payload hash, limited to five minutes, and single-use. Approval also requires the configured Human Supervisor token; the browser phrase alone is not authentication.
  A changed payload, changed hash, missing approval, expired approval, or
  missing runtime configuration rejects the write.
- `graph_mutation_authorized` remains false in a proposal and becomes true
  only in the exact payload sent after successful Gate E3 validation.
- No automatic, background, or silent writes are permitted. The browser
  cannot grant authorization by setting a checkbox or a JSON field.

## PC-001 and epistemic controls

PC-001 is fail-closed. `CONTROLS`, `OWNS`, `FINANCES`,
`EXECUTES_C2`, and prohibited causal predicates are rejected and quarantined;
they are never downgraded to `RELATED_TO`. Intake remains
`SOURCE_REPORTED`; it does not promote claims to `VERIFIED_FACT`.

## Other PR #3 entry panels

The MCP READ/WRITE, JustAskMuse, and MuseIntelligence panels on this PR remain
staged UI components. They are not a substitute for the Python GSA route and
do not imply that a live gateway connection exists. The GSA transport described
above is a separate configured integration at the Python server boundary.

## Deployment and verification boundary

Both PR #3 and PR #4 remain draft and unmerged. This documentation describes
the staged implementation and runtime contract, not a deployed service.
Configure gateway endpoint/token and E3 signing/approver credentials in the runtime
environment or secret manager; never commit credentials. The gateway must
enforce its own authentication, tenant authorization, PC-001 policy, and
payload-hash checks independently of this client.
