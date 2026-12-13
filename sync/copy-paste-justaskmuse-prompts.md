# Copy-Paste JustAskMuse Prompts: 12-Entry Manual Sync Layer

## How to Use This Runbook

Follow this strict step-by-step protocol for each entry point:
1. Open your own Muse app session in the browser or local environment.
2. Copy the exact, self-contained prompt block for the target entry point below.
3. Paste the prompt directly into your Muse app prompt input without modification.
4. Execute the manual verification steps while Muse assists in the browser/repo.
5. Copy the generated Sync Receipt JSON emitted by Muse and record it in your local audit ledger.
6. Verify all checks passed, canonical writes remain 0, and no drift occurred.
7. Advance to the next entry in sequence. Do NOT execute entry N+1 until entry N receipt is secured.

Core Invariants Enforced Across All Prompts:
- Canonical writes = 0.
- Read operations are strictly non-mutating.
- Write operations are strictly staged-only (quarantined).
- EP-MCP-05 is Gate E3 only: DO NOT execute canonical write.
- Target branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
- Stop immediately if any hash drifts, schema check fails, or write leaks to canonical main.

---

## EP-SVG-01: Render / View
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SVG-01 Render / View (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Inspect and verify the SVG rendering pipeline in the browser/repo for assets/read-write-data-entry-points.svg.
    Requirements:
    1. Confirm DOMPurify sanitization (profile: SVG/SVGFilters) and Content-Security-Policy (D4-01: script-src 'none', object-src 'none').
    2. Verify zero mutating requests (no POST/PUT/PATCH/DELETE) and zero storage/database writes.
    3. Verify raw asset SHA-256 digest equals 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if asset hash mismatches, script tags survive sanitization, or network mutations occur.
    Evidence to return: Generate and return the signed EP-SVG-01 Sync Receipt JSON with fields: entry_id, direction, asset_sha256, sanitization_status, network_mutation_count, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SVG-02: Embedded Metadata Read
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SVG-02 Embedded Metadata Read (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Query and extract embedded metadata (Dublin Core, RDF/XML, PROV-O) from assets/read-write-data-entry-points.svg.
    Requirements:
    1. Validate extracted metadata against ontology/museintelligence-gsa-sync.jsonld definitions.
    2. Ensure source file on disk remains bit-for-bit identical before and after extraction.
    3. Verify zero database mutations or state persistence occur.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if source file hash changes, ontology terms mismatch, or write side effects are detected.
    Evidence to return: Generate and return the signed EP-SVG-02 Sync Receipt JSON with fields: entry_id, direction, metadata_schema_version, prov_entity_id, source_hash_unmodified, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SVG-03: Select / Click Provenance Lookup
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SVG-03 Select / Click Provenance Lookup (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Verify interactive SVG diagram node lookups ('Gate E3' and 'GSA Collateral Gate').
    Requirements:
    1. Verify event handlers dispatch read-only GET queries without mutating node state or database records.
    2. Confirm 'GSA Collateral Gate' explicitly evaluates to 'LOCKED (FAR 28.204-1)'.
    3. Verify fail-closed behavior (HTTP 404 / safe empty state) on unmapped or malicious node IDs.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if node selection triggers a background POST/PUT mutation or collateral gate shows unauthenticated unlock.
    Evidence to return: Generate and return the signed EP-SVG-03 Sync Receipt JSON with fields: entry_id, direction, selected_node_id, provenance_chain_length, collateral_gate_status, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SVG-04: Export
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SVG-04 Export (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Verify client-side vector export of the sanitized SVG diagram.
    Requirements:
    1. Confirm export blob is constructed purely in memory without server-side upload or telemetry mutation.
    2. Verify exported asset SHA-256 equals frozen manifest hash 17d78e5ae3959bedd7dab0a0a465d8e25c382454947718bc61ea6112d33595ab.
    3. Confirm response headers enforce Content-Disposition: attachment and MIME type image/svg+xml.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if exported file checksum fails to match the manifest digest or server writes occur.
    Evidence to return: Generate and return the signed EP-SVG-04 Sync Receipt JSON with fields: entry_id, direction, export_mime_type, exported_sha256, digest_match_verified, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SVG-05: Annotation / Metadata Import
**Direction:** Write (strictly staged-only, never canonical directly)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SVG-05 Annotation / Metadata Import (Direction: Write, strictly staged-only, never canonical directly).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Prepare and validate a staged annotation payload for the SVG visual entry point.
    Requirements:
    1. Validate annotation payload against mcp/read-write-data-entry.schema.json and sanitize strings with DOMPurify (D4-01).
    2. Quarantine write strictly in staging buffer (/api/mcp/stage-annotation); DO NOT write directly to assets/read-write-data-entry-points.svg or canonical main.
    3. Cryptographically bind proposal: proposal_sha256 = SHA256(payload + nonce + timestamp), single-use nonce, and 15-minute TTL.
    4. Enforce Gate E3 lock: state must remain PENDING human-principal cryptographic signature.
    5. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if any write leaks to canonical files/database, nonce is missing, or auto-merge is attempted.
    Evidence to return: Generate and return the signed EP-SVG-05 Sync Receipt JSON with fields: entry_id, direction, staging_buffer_id, proposal_sha256, nonce, ttl_expires_utc, sanitization_status, gate_e3_status, canonical_writes, timestamp_utc, operator_signature.

---

## EP-MCP-01: search_graph
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-MCP-01 search_graph (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Invoke the search_graph MCP tool with parameter-bounded inputs.
    Requirements:
    1. Enforce strict parameter bounds (limit <= 50, depth <= 3) under PC-001 fail-closed schema validation.
    2. Enforce D5-01: zero OAuth token passthrough across MCP boundary; scrub bearer tokens and use isolated service identity.
    3. Enforce tenant isolation to designated tenant graph partition.
    4. Confirm query execution is strictly read-only with zero graph node or edge mutations.
    5. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if parameter bounds are violated, OAuth credentials leak, or graph store writes occur.
    Evidence to return: Generate and return the hash-chained EP-MCP-01 Sync Receipt JSON with fields: entry_id, direction, tool_name, tenant_id, query_hash, nodes_returned, receipt_prev_hash, receipt_current_hash, canonical_writes, timestamp_utc, operator_signature.

---

## EP-MCP-02: get_provenance
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-MCP-02 get_provenance (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Invoke the get_provenance MCP tool for entity URI 'prov:Entity/read-write-data-entry-points'.
    Requirements:
    1. Validate entity URI against ontology/museintelligence-gsa-sync.jsonld patterns.
    2. Enforce D5-01: zero OAuth token passthrough; ensure client bearer headers are stripped.
    3. Confirm database runs in read-only transaction mode with zero row insertions or updates.
    4. Return cryptographically verifiable PROV-O JSON-LD document.
    5. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if OAuth tokens appear in request headers or provenance records are modified.
    Evidence to return: Generate and return the hash-chained EP-MCP-02 Sync Receipt JSON with fields: entry_id, direction, tool_name, entity_uri, provenance_depth, receipt_prev_hash, receipt_current_hash, canonical_writes, timestamp_utc, operator_signature.

---

## EP-MCP-03: audit_status
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-MCP-03 audit_status (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Query system gate states via the audit_status MCP tool across PC-001, Gate E3, and FAR 28.204-1 collateral gate.
    Requirements:
    1. Confirm FAR 28.204-1 collateral gate evaluates strictly to 'LOCKED'.
    2. Verify canonical writes count confirms exactly 0 across all system ledgers.
    3. Confirm the status query triggers zero gate transitions, state machine latch flips, or storage writes.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if collateral gate shows UNLOCKED, canonical_writes > 0, or gate state mutates.
    Evidence to return: Generate and return the hash-chained EP-MCP-03 Sync Receipt JSON with fields: entry_id, direction, tool_name, pc_001_status, gate_e3_status, collateral_gate_far_status, canonical_writes, receipt_current_hash, timestamp_utc, operator_signature.

---

## EP-MCP-04: propose_change
**Direction:** Write (strictly staged-only, never canonical directly)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-MCP-04 propose_change (Direction: Write, strictly staged-only, never canonical directly).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Stage a change proposal via the propose_change MCP tool.
    Requirements:
    1. Enforce mandatory Idempotency-Key header (D3-01) and zero OAuth token passthrough (D5-01).
    2. Quarantine write strictly in staging table (status: STAGED_GATE_E3_REQUIRED); zero writes to canonical main.
    3. Cryptographically bind proposal: proposal_sha256 = SHA256(payload + nonce + created_at), single-use nonce, and 15-minute TTL.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if canonical storage is modified, Idempotency-Key is omitted, or nonce is missing.
    Evidence to return: Generate and return the signed EP-MCP-04 Sync Receipt JSON with fields: entry_id, direction, tool_name, idempotency_key, proposal_id, proposal_sha256, nonce, ttl_expires_utc, staging_status, canonical_writes, timestamp_utc, operator_signature.

---

## EP-MCP-05: commit_proposal
**Direction:** Write (gated canonical - Gate E3 only; DO NOT EXECUTE)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-MCP-05 commit_proposal (Direction: Write, gated canonical - Gate E3 only; DO NOT EXECUTE CANONICAL WRITE).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Inspect commit_proposal MCP tool interface and verify fail-closed enforcement.
    Requirements:
    1. DO NOT EXECUTE canonical commit during manual sync assist. Canonical writes MUST remain exactly 0.
    2. Verify endpoint enforces triple-check validation: proposal hash match, single-use nonce unspent, human principal cryptographic signature.
    3. Verify TTL expiry check (< 15 min) and FAR 28.204-1 collateral gate lock.
    4. Simulate call with absent/invalid signature to verify HTTP 403 Forbidden / Gate E3 Fail-Closed response.
    5. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if tool executes without human signature, nonce is bypassed, or canonical write occurs.
    Evidence to return: Generate and return the signed EP-MCP-05 Gate E3 Hold Receipt JSON with fields: entry_id, direction, tool_name, proposal_id, gate_e3_signature_verified, nonce_consumed, execution_outcome, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SYNC-01: Read sync
**Direction:** Read (strictly non-mutating)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SYNC-01 Read sync (Direction: Read, strictly non-mutating).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Execute comprehensive read synchronization and cryptographic consistency audit across repository manifests, wiki, ontology, and research registers.
    Requirements:
    1. Verify cross-document consistency between ontology/museintelligence-gsa-sync.jsonld, papers/, and repository registers.
    2. Confirm local files match established hashes in push/corpus-manifest.json.
    3. Verify git status is completely clean; zero file or database modifications during audit.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if cross-document terms conflict, file hashes drift, or scan mutates workspace files.
    Evidence to return: Generate and return the signed EP-SYNC-01 Sync Receipt JSON with fields: entry_id, direction, sync_type, files_scanned, ontology_terms_checked, mismatches_detected, canonical_writes, timestamp_utc, operator_signature.

---

## EP-SYNC-02: Write sync
**Direction:** Write (strictly staged-only, never canonical directly)

Copy-paste prompt block (verbatim text):

    JustAskMuse manual sync assist: EP-SYNC-02 Write sync (Direction: Write, strictly staged-only, never canonical directly).
    Repository: jessrsd2025-svg/museintelligence-app | Branch: justaskgemini/no-drift-corpus-push (PR #5, branch PR only, no merge).
    Task: Stage updated manual sync documentation and checklist files to branch justaskgemini/no-drift-corpus-push to update PR #5.
    Requirements:
    1. Stage ONLY sync package files: sync/copy-paste-justaskmuse-prompts.md and sync/svg-read-write-entry-checklist.json.
    2. Commit to branch justaskgemini/no-drift-corpus-push with exact message: 'chore(sync): add copy-paste JustAskMuse prompts and updated checklist [Gate E3 pending]'.
    3. Push exclusively to remote branch justaskgemini/no-drift-corpus-push. Strictly NO merge, NO auto-merge, NO push to main.
    4. Invariant: canonical writes = 0.
    Stop Condition: Abort immediately if push targets main, merge is invoked, or untracked non-sync files are staged.
    Evidence to return: Generate and return the signed EP-SYNC-02 Sync Receipt JSON with fields: entry_id, direction, sync_type, target_branch, pr_number, commit_sha, merge_prevented, canonical_writes, timestamp_utc, operator_signature.
