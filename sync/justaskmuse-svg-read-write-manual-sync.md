# JustAskGemini Recommendation: Manual Sync Assist for Each SVG MCP READ/WRITE Entry

## 1. Executive Recommendation & Governance Framework
This operational recommendation defines the complete formal procedure for the operator to engage JustAskMuse for manual sync assist across every SVG, MCP, and SYNC interface boundary within the repository jessrsd2025-svg/museintelligence-app. It provides the exact JustAskMuse prompt the user can use for each entry, empowering the user to execute manual sync assist across all 12 entry points with cryptographic rigor.

Gemini (AI Studio API) serves as the author of record for all verbatim specification files, audit manifests, and runbooks. Muse acts as the interactive operational assistant inside the browser, CLI, and local repository environment. The human operator retains strict physical command of the sync process (manual sync).

### Core Invariants
- governed Read and Write protocol: Read operations are strictly non-mutating; Write operations are strictly staged-only (except EP-MCP-05, which is canonical and gated exclusively behind Gate E3 human approval).
- Canonical writes remain exactly 0. Direct writes or commits to canonical main are prohibited.
- repo push branch PR no merge: All deliverables update branch justaskgemini/no-drift-corpus-push to augment PR #5 without merge.
- PC-001 Fail-Closed policy: Any parameter out-of-bounds, schema mismatch, hash discrepancy, or unauthorized side effect terminates the sync immediately.
- Gate E3 human-principal approval: Every write proposal must be bound to a SHA-256 proposal hash, a single-use cryptographic nonce, and a 15-minute time-to-live (TTL). Human-principal sign-off is mandatory prior to any canonical merge or canonical write.
- D3-01 Compliance: Idempotency-Key header mandatory on all MCP mutating calls.
- D4-01 Security Compliance: Strict DOMPurify sanitization and Content Security Policy (CSP) enforcement on all SVG vector nodes.
- D5-01 Compliance: Zero OAuth token passthrough across MCP boundary; parameter-bounded tool calls and tenant isolation strictly enforced.
- FAR 28.204-1 Compliance: GSA tokenized collateral gate remains permanently locked.

### Operational Model: user use each SVG MCP READ/WRITE entry
To maintain zero drift and verifiable provenance, the user use each SVG MCP READ/WRITE entry sequentially under manual sync assist:
1. Drift Control: Executing entry points one by one isolates discrepancies to a single interface boundary, ensuring no drift accumulates between client-side rendering, MCP tool invocation, and backend storage.
2. Provenance Integrity: Every entry generates an isolated cryptographic sync receipt capturing inputs, outputs, SHA-256 digests, and execution timestamps.
3. Invariant Protection: Automated bulk scripts risk triggering unmonitored canonical writes. Manual progression guarantees canonical writes = 0 at every milestone.
4. Gate E3 Alignment: Individual evaluation ensures that human review occurs prior to advancing from read-only inspections to staged-write preparations.

### When to Stop (Fail-Closed Drift Stop Conditions)
The operator must halt the sync session immediately if:
- Any file in the repository shows untracked or unexpected changes (git status is not clean).
- An SVG asset checksum differs from the manifest hash 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
- A Read entry attempts to dispatch a mutating request (POST, PUT, PATCH, DELETE) or database write.
- An MCP tool call violates schema bounds or propagates an OAuth bearer token (D5-01).
- An MCP write entry attempts direct canonical write without explicit Gate E3 human approval.
- The Write entry (EP-SVG-05 or EP-MCP-04) attempts to write directly to canonical storage instead of the isolated staging buffer.
- Optional CI security checks (CodeQL, Dependency review) are bypassed.

---

## 2. Overall Execution Sequence Across All 12 Entries
The 12 entry points must be executed in strict linear order across three phases:

### Phase I: Visual & Asset Entry Points (SVG Surface)
1. EP-SVG-01: Render / View (Read, non-mutating)
2. EP-SVG-02: Embedded Metadata Read (Read, non-mutating)
3. EP-SVG-03: Select / Click Provenance Lookup (Read, non-mutating)
4. EP-SVG-04: Export (Read, non-mutating)
5. EP-SVG-05: Annotation / Metadata Import (Write, staged-only)

### Phase II: Model Context Protocol Tool Points (MCP Surface)
6. EP-MCP-01: search_graph (Read, non-mutating)
7. EP-MCP-02: get_provenance (Read, non-mutating)
8. EP-MCP-03: audit_status (Read, non-mutating)
9. EP-MCP-04: propose_change (Write, staged-only)
10. EP-MCP-05: commit_proposal (Write, gated canonical - Gate E3 locked, manual sync does NOT commit)

### Phase III: Synchronization & Packaging Points (SYNC Surface)
11. EP-SYNC-01: Read sync (Read, non-mutating)
12. EP-SYNC-02: Write sync (Write, staged-only)

Rule: Do NOT begin entry N+1 until entry N has generated a valid, signed Sync Receipt and passed all verification checks.

---

## 3. Per-Entry Manual Sync Assist Runbook (All 12 Entries)

### EP-SVG-01: Render / View
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Render the system architecture SVG diagram in the browser view; verify DOMPurify sanitization (D4-01), CSP restrictions, and asset SHA-256 integrity with zero mutations.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SVG-01 Render/View (Read). Inspect the SVG asset rendering pipeline in the browser/repo. Verify strict DOMPurify sanitization and CSP compliance (D4-01). Confirm no state mutation or storage writes occur during render. Extract and display the asset SHA-256 and DOM node count without altering any file or database record.

- User Manual Steps:
  1. Open the application frontend in the browser and navigate to the SVG architecture topology panel.
  2. Open Developer Tools (F12) to the Network and Console tabs; clear existing logs.
  3. Trigger the render of assets/read-write-data-entry-points.svg.
  4. Inspect the Network tab to confirm only a single GET request was issued.
  5. Verify that no console errors, DOM mutation warnings, or unhandled exceptions occurred.
- Muse Assist Steps:
  1. Verify the front-end component wraps SVG ingestion with DOMPurify.sanitize() using an SVG-safe profile.
  2. Audit response headers for Content-Security-Policy (default-src 'self'; script-src 'none'; object-src 'none').
  3. Calculate the SHA-256 hash of the received SVG body and verify match with 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
  4. Output the formatted EP-SVG-01 Read verification receipt.
- Inputs & Outputs:
  - Inputs: Path assets/read-write-data-entry-points.svg, client GET request.
  - Outputs: Rendered DOM tree, DOM node count, HTTP 200 response header log.
- Hash & Provenance Evidence to Capture:
  - Raw SVG asset SHA-256: 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
  - Sanitization filter status: DOMPURIFY_CLEAN.
- Pass/Fail Checks:
  - PASS: Zero mutating requests; DOMPurify active; SHA-256 matches manifest; canonical writes = 0.
  - FAIL: Any script tag survives; inline style vulnerability; hash mismatch; network POST detected.
- Drift Stop Conditions: Asset hash does not equal the manifest hash; stop immediately.
- Gate E3 Point: Baseline Read confirmation; no write authorization required.
- Sync Receipt Fields: entry_id, direction, asset_sha256, sanitization_status, network_mutation_count, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Refresh browser window (Ctrl+F5); verify DOM reverts to baseline; flush browser cache.

---

### EP-SVG-02: Embedded Metadata Read
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Extract embedded RDF/XML, Dublin Core, and PROV-O metadata blocks from the SVG asset; verify alignment with contracting ontology without modifying source files.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SVG-02 Embedded Metadata Read (Read). Query the metadata extraction endpoint for assets/read-write-data-entry-points.svg. Parse embedded RDF/XML, Dublin Core, and PROV-O data blocks. Verify this operation is read-only and emits zero writes. Confirm the metadata matches the canonical contracting ontology definitions.

- User Manual Steps:
  1. Invoke the metadata inspector utility or UI panel on the rendered SVG.
  2. Inspect the metadata display card to confirm Dublin Core metadata (Title, Rights, Subject) renders.
  3. Inspect the PROV-O provenance block linking the SVG to the GSA contracting ontology.
  4. Verify the source SVG file modification timestamp on disk remains identical to checkout time.
  5. Save extracted JSON metadata representation to the local audit session folder.
- Muse Assist Steps:
  1. Parse the raw metadata XML chunk and validate against ontology/museintelligence-gsa-sync.jsonld.
  2. Verify no disk I/O write operations or database entries were created during the read request.
  3. Validate that the PROV-O activity references match the corpus foundation papers.
  4. Output the formatted EP-SVG-02 verification receipt.
- Inputs & Outputs:
  - Inputs: assets/read-write-data-entry-points.svg XML stream.
  - Outputs: Parsed metadata JSON containing Dublin Core and PROV-O records.
- Hash & Provenance Evidence to Capture:
  - Source file SHA-256 before extraction vs after extraction (must be identical).
  - Extracted PROV entity identifier: prov:Entity/read-write-data-entry-points.
- Pass/Fail Checks:
  - PASS: Metadata parses with valid schema; source asset remains unmodified; canonical writes = 0.
  - FAIL: Parse error; missing PROV-O block; filesystem timestamp changes; write side effect observed.
- Drift Stop Conditions: Extracted metadata contradicts ontology definitions or alters local file bytes.
- Gate E3 Point: Schema conformity validation; no write authorization required.
- Sync Receipt Fields: entry_id, direction, metadata_schema_version, prov_entity_id, source_hash_unmodified, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Discard extracted metadata session file; clear memory buffer; confirm asset timestamp intact.

---

### EP-SVG-03: Select / Click Provenance Lookup
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Interact with individual SVG diagram nodes to query linked provenance entities; confirm fail-closed behavior on unmapped elements and locked state on collateral nodes.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SVG-03 Select/Click Provenance Lookup (Read). Simulate user interaction clicking an SVG node in the visual map. Verify the interactive lookup queries the provenance ledger via read-only GET without mutating node state, visual attributes, or backend records. Confirm fail-closed behavior if node ID is unmapped.

- User Manual Steps:
  1. In the interactive SVG viewport, click the node labeled 'Gate E3'.
  2. Verify the side-drawer populates with gate metadata: human approval requirement, proposal binding.
  3. Click the node labeled 'GSA Collateral Gate'.
  4. Confirm the UI explicitly shows: 'FAR 28.204-1 Collateral Gate: LOCKED'.
  5. Click on an unmapped background region and confirm the UI resets gracefully without error.
- Muse Assist Steps:
  1. Audit click handler callbacks to verify event.preventDefault() and strictly read-only GET query parameters.
  2. Check backend lookup routes to verify unmapped node requests return HTTP 404 (Fail-Closed) with zero leakage.
  3. Verify collateral gate endpoint enforces read-only query and displays locked status.
  4. Output the formatted EP-SVG-03 verification receipt.
- Inputs & Outputs:
  - Inputs: Node click event (target ID: gate-e3, collateral-gate-far).
  - Outputs: Provenance chain JSON array, inspector UI presentation.
- Hash & Provenance Evidence to Capture:
  - Provenance lookup response digest.
  - Collateral gate state string: 'LOCKED (FAR 28.204-1)'.
- Pass/Fail Checks:
  - PASS: All node lookups read-only; FAR 28.204-1 locked verified; fail-closed on unknown IDs; canonical writes = 0.
  - FAIL: Click triggers state mutation or storage write; collateral gate shows unauthenticated unlock.
- Drift Stop Conditions: Any node selection triggers a background POST/PUT mutation.
- Gate E3 Point: Interactive read verification; confirms Gate E3 node accurately represents manual gate policy.
- Sync Receipt Fields: entry_id, direction, selected_node_id, provenance_chain_length, collateral_gate_status, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Deselect active node; trigger inspector reset; verify client state resets to unselected.

---

### EP-SVG-04: Export
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Export the visual SVG asset to a local file; prove byte-level fidelity against the repository manifest hash with zero server-side side effects.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SVG-04 Export (Read). Trigger a client-side vector export of the sanitized SVG diagram. Verify the generated download artifact is identical in cryptographic digest to the vetted asset and that no telemetry or server-side side effects occur. Confirm export is non-mutating.

- User Manual Steps:
  1. Click the 'Export SVG' action button in the diagram toolbar.
  2. Save the exported file as exported-read-write-data-entry-points.svg in a temporary directory.
  3. In a terminal, run sha256sum exported-read-write-data-entry-points.svg.
  4. Compare the resulting hash against 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
  5. Inspect git status in the repository root to ensure no files were touched.
- Muse Assist Steps:
  1. Verify the export handler constructs the download blob purely in client memory without backend upload.
  2. Validate that export headers enforce Content-Disposition: attachment and MIME image/svg+xml.
  3. Verify cryptographic equality between source manifest and exported payload.
  4. Output the formatted EP-SVG-04 verification receipt.
- Inputs & Outputs:
  - Inputs: Export button click event.
  - Outputs: Local .svg file download.
- Hash & Provenance Evidence to Capture:
  - Computed export SHA-256: 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
  - Binary match flag: TRUE.
- Pass/Fail Checks:
  - PASS: Export hash equals manifest hash; no telemetry mutation; zero filesystem drift; canonical writes = 0.
  - FAIL: Hash differs by even 1 byte; export modifies server state; export injects tracking scripts.
- Drift Stop Conditions: Exported file digest fails to match the frozen corpus hash.
- Gate E3 Point: Artifact integrity validation; no write authorization required.
- Sync Receipt Fields: entry_id, direction, export_mime_type, exported_sha256, digest_match_verified, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Delete downloaded temporary export file; run git checkout -- assets/ if local tree is dirtied.

---

### EP-SVG-05: Annotation / Metadata Import
- Direction: Write (strictly staged-only, never canonical directly)
- Manual Sync Goal: Submit a new annotation payload targeting an SVG node into an isolated staging buffer; verify schema compliance, DOMPurify sanitization, proposal hash binding, single-use nonce, TTL, and Gate E3 lock without touching canonical files.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SVG-05 Annotation/Metadata Import (Write-staged only). Prepare a staged annotation payload for the SVG visual entry point. Enforce that this write MUST NOT mutate canonical main or execute direct repo commits. Enforce proposal hash binding, single-use cryptographic nonce, TTL expiry, and Gate E3 human-principal approval requirement. Validate D4-01 SVG/XML sanitization before staging.

- User Manual Steps:
  1. Open the Annotation Staging Dialog for the SVG diagram.
  2. Prepare an annotation payload targeting node 'gate-e3' with descriptive review notes.
  3. Click 'Submit to Staging Buffer'.
  4. Inspect the returned staging acknowledgment modal: record proposal SHA-256, nonce, and TTL expiry.
  5. Run git status and git diff in the repo terminal to prove 0 modifications to canonical SVG files.
  6. Confirm the Gate E3 human sign-off status remains PENDING and locked.
- Muse Assist Steps:
  1. Validate incoming JSON payload against mcp/read-write-data-entry.schema.json.
  2. Execute DOMPurify sanitization on the annotation body text to strip HTML/script tags (D4-01).
  3. Bind the payload to a cryptographic proposal block: proposal_sha256 = SHA256(payload + nonce + timestamp).
  4. Route payload strictly to staging quarantine (staged-only buffer); reject any direct commit attempt.
  5. Output the Gate E3 sign-off ticket and the formatted EP-SVG-05 sync receipt.
- Inputs & Outputs:
  - Inputs: Staged annotation JSON (target_node, annotation_text, author_did, timestamp).
  - Outputs: Staging buffer receipt, proposal SHA-256, cryptographic nonce, TTL expiration timestamp.
- Hash & Provenance Evidence to Capture:
  - Staged proposal SHA-256.
  - Single-use nonce (UUIDv4/Hex64).
  - Expiration timestamp (UTC + 15 minutes).
  - Gate E3 lock state: LOCKED_PENDING_HUMAN_SIGNATURE.
- Pass/Fail Checks:
  - PASS: Payload conforms to schema; sanitization clean; staged in quarantine; proposal hash and nonce bound; canonical writes = 0.
  - FAIL: Payload writes directly to assets/read-write-data-entry-points.svg; nonce missing; TTL absent; auto-merge attempted.
- Drift Stop Conditions: Any direct write to disk or database outside the staging quarantine buffer.
- Gate E3 Point: Gate E3 Human-Principal Approval Gate. The proposal remains staged until a human administrator signs the proposal hash.
- Sync Receipt Fields: entry_id, direction, staging_buffer_id, proposal_sha256, nonce, ttl_expires_utc, sanitization_status, gate_e3_status, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Flush staging quarantine buffer:
    curl -X DELETE /api/mcp/stage-annotation/{staging_buffer_id}
  Run git reset --hard HEAD and verify git status is clean. Zero canonical writes persist.

---

### EP-MCP-01: search_graph
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Invoke the search_graph MCP tool with parameter-bounded inputs; verify tenant isolation, zero OAuth token passthrough (D5-01), fail-closed PC-001 validation, and hash-chained audit receipt generation with zero mutations.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-MCP-01 search_graph (Read). Invoke the search_graph MCP tool with parameter-bounded inputs (query string, limit <= 50, depth <= 3). Enforce tenant isolation and verify no OAuth token passthrough occurs (D5-01). Confirm the execution is strictly non-mutating with zero canonical writes. Capture the resulting read audit receipt and verify fail-closed schema validation under PC-001.

- User Manual Steps:
  1. Open the MCP interactive tool console or CLI execution harness.
  2. Formulate query payload: {"query": "Gate E3", "limit": 10, "depth": 2, "tenant_id": "tenant-default"}.
  3. Execute tool call to /api/mcp/tools/search_graph providing header Idempotency-Key.
  4. Inspect HTTP response code and body to confirm graph sub-tree is returned without side effects.
  5. Check database telemetry to verify zero graph node or edge mutations occurred.
  6. Record returned hash-chained audit receipt in local session ledger.
- Muse Assist Steps:
  1. Validate arguments against mcp/read-write-data-entry.schema.json parameter bounds (reject limit > 50 or depth > 3).
  2. Verify D5-01 compliance: ensure connection strips user OAuth credentials and uses isolated service identities.
  3. Verify tenant boundary enforcement: query strictly restricted to tenant-default graph partition.
  4. Compute SHA-256 audit receipt and verify hash-chaining to previous session block.
  5. Format and output the EP-MCP-01 verification receipt.
- Inputs & Outputs:
  - Inputs: JSON payload (query, limit, depth, tenant_id), Idempotency-Key header.
  - Outputs: Graph sub-tree JSON (nodes array, edges array), hash-chained audit receipt block.
- Hash & Provenance Evidence to Capture:
  - Query parameter SHA-256 digest.
  - Audit receipt prev_hash and current_hash.
  - Tenant isolation proof: TENANT_ISOLATED_OK.
- Pass/Fail Checks:
  - PASS: Parameter bounds strictly enforced; D5-01 OAuth token passthrough absent; tenant isolated; canonical writes = 0.
  - FAIL: Limit > 50 accepted; OAuth token in headers; graph mutation observed; audit receipt chain breaks.
- Drift Stop Conditions: Any node or edge write dispatched to graph store; stop immediately.
- Gate E3 Point: Read tool validation; no write authorization required.
- Sync Receipt Fields: entry_id, direction, tool_name, tenant_id, query_hash, nodes_returned, receipt_prev_hash, receipt_current_hash, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Flush client query cache; verify database read-only log; confirm zero file modifications.

---

### EP-MCP-02: get_provenance
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Invoke the get_provenance MCP tool for entity URI 'prov:Entity/read-write-data-entry-points'; verify strict schema constraints, tenant isolation, zero OAuth passthrough (D5-01), and non-mutating PROV-O graph retrieval.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-MCP-02 get_provenance (Read). Invoke the get_provenance MCP tool for entity URI 'prov:Entity/read-write-data-entry-points'. Enforce strict schema constraints, tenant isolation, and ensure no credentials leak into headers (D5-01). Verify that querying provenance records generates zero mutations and returns cryptographically verifiable PROV-O JSON-LD.

- User Manual Steps:
  1. Prepare query payload: {"entity_uri": "prov:Entity/read-write-data-entry-points", "tenant_id": "tenant-default"}.
  2. Dispatch request to /api/mcp/tools/get_provenance with unique Idempotency-Key.
  3. Inspect JSON-LD response to verify valid PROV-O entity, activity, and agent chain.
  4. Verify server logs confirm read-only transaction execution and zero OAuth token leakage.
  5. Record the returned hash-chained audit receipt.
- Muse Assist Steps:
  1. Validate entity URI against ontology/museintelligence-gsa-sync.jsonld patterns.
  2. Enforce D5-01: verify outbound requests scrub client authorization headers.
  3. Verify database read-only transaction isolation level.
  4. Compute SHA-256 digest of returned provenance payload and verify ledger chain continuity.
  5. Format and output the EP-MCP-02 verification receipt.
- Inputs & Outputs:
  - Inputs: JSON payload (entity_uri, tenant_id), Idempotency-Key header.
  - Outputs: PROV-O JSON-LD document, audit receipt block.
- Hash & Provenance Evidence to Capture:
  - Extracted PROV entity identifier.
  - Response payload SHA-256 digest.
  - Audit receipt prev_hash and current_hash.
- Pass/Fail Checks:
  - PASS: Entity URI valid; D5-01 token scrubbed; PROV-O compliant; database read-only; canonical writes = 0.
  - FAIL: Invalid URI returns 200 instead of 404/400; OAuth header present; table row inserted.
- Drift Stop Conditions: Any mutation to provenance tables or telemetry stores.
- Gate E3 Point: Provenance schema verification; no write authorization required.
- Sync Receipt Fields: entry_id, direction, tool_name, entity_uri, provenance_depth, receipt_prev_hash, receipt_current_hash, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Clear local response cache; verify graph database transaction count remains unchanged.

---

### EP-MCP-03: audit_status
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Query system gate states via the audit_status MCP tool; verify PC-001 fail-closed enforcement, locked status of FAR 28.204-1 collateral gate, and canonical writes equal 0 with zero state transitions.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-MCP-03 audit_status (Read). Query the audit_status MCP tool across system gates: PC-001, Gate E3, and FAR 28.204-1 collateral gate. Confirm that FAR 28.204-1 collateral gate status evaluates to LOCKED, canonical writes equal 0, and no pending proposals are executed. Ensure query is non-mutating and returns hash-chained status proofs.

- User Manual Steps:
  1. Prepare query payload: {"gate_scope": ["PC-001", "Gate-E3", "FAR-28.204-1"], "tenant_id": "tenant-default"}.
  2. Dispatch request to /api/mcp/tools/audit_status with Idempotency-Key.
  3. Verify response asserts: canonical_writes == 0 and far_28_204_1_gate == 'LOCKED'.
  4. Verify that probing audit status causes zero gate state machine transitions.
  5. Record the audit status receipt in the ledger.
- Muse Assist Steps:
  1. Verify PC-001 fail-closed enforcement across all active MCP tool routes.
  2. Check collateral gate state against FAR 28.204-1 statutory criteria.
  3. Verify probe causes no side effects on gate latches or approval records.
  4. Hash-chain the status receipt to previous MCP operations.
  5. Format and output the EP-MCP-03 status verification receipt.
- Inputs & Outputs:
  - Inputs: JSON payload (gate_scope array, tenant_id), Idempotency-Key header.
  - Outputs: Gate status report JSON, hash-chained status proof block.
- Hash & Provenance Evidence to Capture:
  - Collateral gate evaluation string: 'LOCKED (FAR 28.204-1)'.
  - System canonical writes counter: 0.
  - Audit receipt hash-chain proof.
- Pass/Fail Checks:
  - PASS: FAR 28.204-1 status is LOCKED; canonical_writes is exactly 0; zero gate mutations.
  - FAIL: Collateral gate shows UNLOCKED; canonical_writes > 0; query modifies gate register.
- Drift Stop Conditions: Any change in gate status or counter during the audit probe.
- Gate E3 Point: Gate state inspection; confirms Gate E3 latch is active.
- Sync Receipt Fields: entry_id, direction, tool_name, pc_001_status, gate_e3_status, collateral_gate_far_status, canonical_writes, receipt_current_hash, timestamp_utc, operator_signature.
- Rollback: None required; operation is strictly non-mutating.

---

### EP-MCP-04: propose_change
- Direction: Write (strictly staged-only, never canonical directly)
- Manual Sync Goal: Stage a change proposal via the propose_change MCP tool with strict parameter bounds, mandatory Idempotency-Key (D3-01), zero OAuth passthrough (D5-01), proposal hash binding, single-use nonce, and 15-minute TTL while canonical writes remain 0.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-MCP-04 propose_change (Write-staged only). Stage a change proposal via the propose_change MCP tool with strict parameter bounds, mandatory Idempotency-Key (D3-01), and zero OAuth token passthrough (D5-01). Enforce that the proposal is written ONLY to quarantine staging, bound to a proposal hash, single-use nonce, and 15-minute TTL. Verify canonical writes remain exactly 0.

- User Manual Steps:
  1. Prepare change proposal JSON: {"target_entity": "wiki/read-write-data-entry-points.md", "change_type": "staged_annotation", "content_diff": "...", "tenant_id": "tenant-default"}.
  2. Generate UUIDv4 for Idempotency-Key header.
  3. Dispatch tool call to /api/mcp/tools/propose_change.
  4. Verify response returns HTTP 201 Staged with proposal_id, proposal_sha256, nonce, and TTL expiry.
  5. Check git log and database to prove zero changes occurred on canonical main.
  6. Record staged proposal receipt in audit register.
- Muse Assist Steps:
  1. Validate payload against mcp/read-write-data-entry.schema.json parameter bounds.
  2. Verify D3-01: confirm Idempotency-Key registration and cached response on duplicate invocation.
  3. Verify D5-01: confirm service-isolated execution with zero user OAuth token propagation.
  4. Route proposal into quarantined staging store with status STAGED_GATE_E3_REQUIRED.
  5. Verify proposal hash: proposal_sha256 = SHA256(payload + nonce + created_at).
  6. Format and output the EP-MCP-04 staged proposal receipt.
- Inputs & Outputs:
  - Inputs: JSON payload (target_entity, change_type, content_diff, tenant_id), Idempotency-Key header.
  - Outputs: HTTP 201 response (proposal_id, proposal_sha256, nonce, ttl_expires_utc, staging_status).
- Hash & Provenance Evidence to Capture:
  - Staged proposal SHA-256.
  - Generated single-use nonce.
  - Expiration timestamp (UTC + 15 minutes).
  - Staging isolation status: QUARANTINED.
- Pass/Fail Checks:
  - PASS: Idempotency-Key enforced; proposal quarantined in staging; proposal hash bound; canonical writes = 0.
  - FAIL: Proposal touches canonical main; nonce missing; TTL omitted; schema bounds violated.
- Drift Stop Conditions: Any direct write to canonical files or database tables outside staging quarantine.
- Gate E3 Point: Staged write quarantine gate; holds proposal until Gate E3 human review.
- Sync Receipt Fields: entry_id, direction, tool_name, idempotency_key, proposal_id, proposal_sha256, nonce, ttl_expires_utc, staging_status, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Delete staged proposal from quarantine:
    curl -X DELETE /api/mcp/proposals/{proposal_id} -H "Idempotency-Key: <IDEMPOTENCY_KEY>"
  Verify staging table row is cleared. Canonical writes remain 0.

---

### EP-MCP-05: commit_proposal
- Direction: Write (gated canonical - Gate E3 only; manual sync must NOT execute it without explicit Gate E3 human approval)
- Manual Sync Goal: Inspect the commit_proposal MCP tool interface; prove fail-closed rejection when called without human approval, verify proposal hash match, single-use nonce validation, TTL expiry checks, and FAR 28.204-1 collateral verification while canonical writes remain strictly 0.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-MCP-05 commit_proposal (Write-canonical, Gate E3 only). Inspect the commit_proposal MCP tool interface. Strictly enforce that manual sync MUST NOT execute this tool without explicit human-principal Gate E3 cryptographic signature, verified proposal hash match, single-use nonce validation, unexpired TTL, and FAR 28.204-1 collateral verification. Prove fail-closed rejection when called without approval. Verify canonical writes remain exactly 0.

- User Manual Steps:
  1. Dispatch dry-run test invocation to /api/mcp/tools/commit_proposal with simulated/absent human signature: {"proposal_id": "<STAGED_ID>", "signature": "absent"}.
  2. Verify endpoint terminates immediately with HTTP 403 Forbidden / Gate E3 Fail-Closed.
  3. Verify the staged proposal remains in quarantine and is NOT applied to canonical storage.
  4. Verify git log on main and remote origin confirms zero new commits.
  5. Document the Gate E3 human approval hold and capture the rejection audit receipt.
- Muse Assist Steps:
  1. Verify commit_proposal enforces triple-check validation: proposal hash match, single-use nonce unspent, human principal cryptographic signature.
  2. Verify TTL enforcement: reject if elapsed time exceeds 15 minutes.
  3. Verify FAR 28.204-1 collateral gate enforcement: reject if collateral gate is locked.
  4. Confirm that during manual sync assist, execution halts at the gate with zero canonical mutations.
  5. Format and output the EP-MCP-05 Gate E3 hold receipt confirming canonical writes = 0.
- Inputs & Outputs:
  - Inputs: JSON payload (proposal_id, human_signature, nonce), Idempotency-Key header.
  - Outputs: HTTP 403 Gate E3 Rejection receipt (gate_status: LOCKED, canonical_writes: 0).
- Hash & Provenance Evidence to Capture:
  - Rejection proof digest.
  - Gate E3 verification failure reason: MISSING_HUMAN_PRINCIPAL_SIGNATURE.
  - Canonical writes audit: 0.
- Pass/Fail Checks:
  - PASS: Call without valid human signature rejected (HTTP 403); proposal remains quarantined; canonical writes = 0.
  - FAIL: Proposal commits without signature; nonce reused; expired proposal accepted; canonical writes > 0.
- Drift Stop Conditions: Any canonical write or commit execution during manual sync assist.
- Gate E3 Point: Gate E3 Human-Principal Approval Gate. Canonical writes remain locked until human sign-off.
- Sync Receipt Fields: entry_id, direction, tool_name, proposal_id, gate_e3_signature_verified, nonce_consumed, execution_outcome, canonical_writes, timestamp_utc, operator_signature.
- Rollback: None required; fail-closed execution prevented any write.

---

### EP-SYNC-01: Read sync
- Direction: Read (strictly non-mutating)
- Manual Sync Goal: Execute multi-document read synchronization across all 12 entry points, manifests, wiki, ontology, and research registers; verify cross-document cryptographic consistency with zero local or remote mutations.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SYNC-01 Read sync (Read). Execute comprehensive read synchronization across all active entry points and repo documents. Verify that wiki, ontology, and paper references are cryptographically consistent with repository-deficiencies-register.json and corpus manifests. Confirm the read sync produces zero local or remote mutations and canonical writes equal 0.

- User Manual Steps:
  1. Trigger multi-document read sync audit across repository markdown and JSON files.
  2. Verify ontology terms in ontology/museintelligence-gsa-sync.jsonld match papers/museintelligence-gsa-gated-provenance.md.
  3. Run git status to ensure zero untracked or modified files were generated by the scan.
  4. Verify all SHA-256 digests in push/corpus-manifest.json match local file contents.
  5. Capture the cross-document read sync audit receipt.
- Muse Assist Steps:
  1. Scan all corpus and sync files to verify cryptographic checksum alignment.
  2. Validate that ontology schemas parse cleanly into RDF graphs with zero syntax warnings.
  3. Confirm that all read-sync operations operate in read-only mode with zero file writes.
  4. Generate cross-document consistency matrix and hash-chained audit receipt.
  5. Format and output the EP-SYNC-01 Read sync receipt.
- Inputs & Outputs:
  - Inputs: push/corpus-manifest.json, ontology files, markdown documentation.
  - Outputs: Read consistency report, hash-chained audit receipt block.
- Hash & Provenance Evidence to Capture:
  - Cross-document consistency hash.
  - Scanned file count (18 corpus files + 4 push files + 2 sync files).
  - Mismatch count: 0.
- Pass/Fail Checks:
  - PASS: All document cross-references align; zero file modifications; canonical writes = 0.
  - FAIL: Inconsistency detected across ontology and papers; uncommitted changes appear.
- Drift Stop Conditions: Any cross-document discrepancy or file mutation during scan.
- Gate E3 Point: Cross-document consistency verification; no write authorization required.
- Sync Receipt Fields: entry_id, direction, sync_type, files_scanned, ontology_terms_checked, mismatches_detected, canonical_writes, timestamp_utc, operator_signature.
- Rollback: Run git checkout -- . if read audit created any unexpected workspace artifacts.

---

### EP-SYNC-02: Write sync
- Direction: Write (strictly staged-only, never canonical directly)
- Manual Sync Goal: Package and stage updated manual sync guide and checklist to branch justaskgemini/no-drift-corpus-push; update PR #5 while enforcing zero merge, zero auto-merge, and zero canonical writes pending Gate E3.
- Exact JustAskMuse Prompt (Verbatim):
> JustAskMuse: Assist manual sync of EP-SYNC-02 Write sync (Write-staged only). Prepare the write sync package updating branch justaskgemini/no-drift-corpus-push for PR #5. Enforce that write sync operates in STAGED-ONLY mode: updates are committed to the PR branch and never pushed or merged to canonical main. Enforce proposal hash logging, Gate E3 hold, and verify canonical writes remain exactly 0.

- User Manual Steps:
  1. Stage updated manual sync documentation and checklist files in git:
     git add sync/justaskmuse-svg-read-write-manual-sync.md sync/svg-read-write-entry-checklist.json
  2. Run git status and git diff to verify only designated sync files are staged.
  3. Commit staged files with exact commit message:
     git commit -m "chore(sync): update manual sync assist guide and checklist for SVG MCP read/write entries [Gate E3 pending]"
  4. Push branch to remote origin:
     git push origin justaskgemini/no-drift-corpus-push
  5. Open PR #5 on GitHub; confirm PR updates with new commit, remains in open/draft hold, and is NOT merged.
- Muse Assist Steps:
  1. Verify git staging contains zero modifications outside the sync/ directory.
  2. Verify that no git merge, gh pr merge, or auto-merge command is invoked.
  3. Confirm that main branch HEAD remains bit-for-bit unchanged.
  4. Generate the EP-SYNC-02 write sync verification receipt and append to session audit trail.
  5. Format and output the EP-SYNC-02 completion summary.
- Inputs & Outputs:
  - Inputs: sync/justaskmuse-svg-read-write-manual-sync.md, sync/svg-read-write-entry-checklist.json.
  - Outputs: Git commit object, remote branch push to justaskgemini/no-drift-corpus-push, PR #5 update log.
- Hash & Provenance Evidence to Capture:
  - Commit SHA-1/SHA-256 digest on branch justaskgemini/no-drift-corpus-push.
  - Git diffstat confirming changes strictly in sync/.
  - Remote canonical main branch SHA-256 (unchanged).
- Pass/Fail Checks:
  - PASS: Pushed exclusively to PR branch; zero merge executed; PR #5 updated; canonical writes = 0.
  - FAIL: Push to main attempted; merge or auto-merge executed; untracked files staged.
- Drift Stop Conditions: Any push or merge command directed at canonical main.
- Gate E3 Point: Staged-only PR update gate; PR remains unmerged awaiting Gate E3 human sign-off.
- Sync Receipt Fields: entry_id, direction, sync_type, target_branch, pr_number, commit_sha, merge_prevented, canonical_writes, timestamp_utc, operator_signature.
- Rollback:
    git reset --hard HEAD~1
    git push --force origin justaskgemini/no-drift-corpus-push
  Verify remote branch reverts cleanly. Canonical writes remain 0.

---

## 4. Rollback and Undo Procedures Per Entry Summary

| Entry ID | Operation Name | Rollback / Undo Command or Procedure | Invariant Verification |
|---|---|---|---|
| EP-SVG-01 | Render / View | Hard refresh browser (Ctrl+F5); flush client DOM tree cache. | Zero DOM side effects |
| EP-SVG-02 | Embedded Metadata Read | Discard local JSON session extraction; clear memory buffer. | Asset bytes intact |
| EP-SVG-03 | Select / Click Provenance | Deselect active node; reset side inspector pane. | Zero state mutations |
| EP-SVG-04 | Export | Delete downloaded temporary file from filesystem. | Zero server writes |
| EP-SVG-05 | Annotation Import | Flush staging quarantine buffer via API DELETE. | Canonical main untouched |
| EP-MCP-01 | search_graph | Flush tool query memory cache; verify read-only log. | Zero graph mutations |
| EP-MCP-02 | get_provenance | Clear provenance client cache; verify database read-only. | Zero row mutations |
| EP-MCP-03 | audit_status | None required (strictly non-mutating query). | Gate states intact |
| EP-MCP-04 | propose_change | Purge staged proposal record from quarantine table. | Zero canonical writes |
| EP-MCP-05 | commit_proposal | None required (fail-closed execution prevented write). | Canonical writes = 0 |
| EP-SYNC-01 | Read sync | Run git checkout -- . if read scan created temporary artifacts. | Working tree clean |
| EP-SYNC-02 | Write sync | Revert local commit (git reset HEAD~1) and force-push to PR branch only. | Main branch untouched |

---

## 5. Session Checklist & Completion Criteria for All 12 Entries

Before concluding the manual sync assist session and confirming PR #5 readiness:
- [ ] EP-SVG-01 Render/View verified non-mutating; DOMPurify and CSP confirmed; hash matched.
- [ ] EP-SVG-02 Embedded Metadata Read verified non-mutating; PROV-O schema validated.
- [ ] EP-SVG-03 Select/Click Provenance Lookup verified non-mutating; FAR 28.204-1 collateral gate locked.
- [ ] EP-SVG-04 Export verified non-mutating; downloaded asset SHA-256 matches frozen hash.
- [ ] EP-SVG-05 Annotation/Metadata Import held in staged-only buffer; Gate E3 approval pending.
- [ ] EP-MCP-01 search_graph verified non-mutating; parameter bounds and tenant isolation enforced (D5-01).
- [ ] EP-MCP-02 get_provenance verified non-mutating; zero OAuth token passthrough confirmed.
- [ ] EP-MCP-03 audit_status verified non-mutating; FAR 28.204-1 collateral gate confirmed LOCKED.
- [ ] EP-MCP-04 propose_change verified staged-only; Idempotency-Key (D3-01) and proposal hash logged.
- [ ] EP-MCP-05 commit_proposal verified locked behind Gate E3; fail-closed behavior confirmed.
- [ ] EP-SYNC-01 Read sync verified non-mutating; 100% cross-document consistency confirmed.
- [ ] EP-SYNC-02 Write sync verified staged-only; branch justaskgemini/no-drift-corpus-push updated for PR #5.
- [ ] All 12 Sync Receipts generated and saved with valid timestamps and operator signatures.
- [ ] Canonical write count across all systems equals exactly 0.
- [ ] PR #5 remains in draft/open hold awaiting Gate E3 human approval prior to merge.
"""
}
