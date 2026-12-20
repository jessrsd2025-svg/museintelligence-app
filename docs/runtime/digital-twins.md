# Digital twin workflow layer — AEQ-RTC-20261220-001

Status: DESIGN CANDIDATE | FUNCTIONAL ACCEPTANCE HOLD.
Parent: [Convergence review](ChatGPT-review-AEQ-20261220-Runtime-Convergence.md). See [runtime](runtime.md) and [workflows](workflows.md).

## 1. Purpose
A digital twin is a versioned, tenant-owned representation of organizational state. It is a preflight validation and planning model inside MuseIntelligence, not an autonomous agent, signer, separate runtime, or external system of record. The corpus remains read-only; tenant data and simulation results remain isolated.

## 2. Candidate snapshot model

| Twin | State | Provenance requirement |
|---|---|---|
| Enterprise | Capabilities, optional identifiers, verified past performance | Customer-authorized sources and source locators |
| Contract | Requirements, clauses, deliverables, versions | Original document SHA-256 and page/section locators |
| Milestone | Planned due dates, status, evidence references, proposed outcomes | Explicit distinction between reported and reviewed accomplishments |
| Workflow | Task state, tool permissions, preflight results, receipt IDs | Authenticated identities, pinned configuration and policy |
| Governance | Applicable controls, review status, prohibited predicates, authorization state | Versioned governing policy; final Gate E3 deferred |

Each snapshot: tenant_id, twin_id, kind, schema_version, monotonic version, previous_snapshot_sha256 (where applicable), snapshot_sha256, observed_at_utc, source_ids, evidence_class, review_status, state, and staleness policy. A digest binds exact snapshot bytes; it does not establish factual truth or authorize changes. Generated fields are DERIVED and cannot overwrite primary evidence.

## 3. Synchronization and preflight
Read only from configured authorized sources. Validate schema, identity, tenant boundary, evidence lineage and version. Preserve prior snapshots and their evidence; stage prospective updates separately. Compare expected version at proposal and execution time. A mismatch produces STALE_STATE, not an automatic correction or retry. Detect contradictory sources and missing values; a missing record is not negative evidence. No cross-tenant transfer or automatic access expansion. Customer controls retention, credentials and installation.

## 4. Example (illustrative, not a live result)
A contracting firm supplies a requirement and capability register. The runtime identifies a potential match and an evidence gap, then stages a proposed milestone and draft tool capability. The twin references the source passage and immutable snapshot version. Muse reviews the evidence; a human may decide whether the result is acceptable. No financial commitment, compliance certification or canonical write occurs.

## 5. Acceptance test plan (NOT RUN)
DT-01 source-linked snapshot can be reconstructed from registered evidence.
DT-02 tenant isolation denies cross-organization read and write.
DT-03 stale version is rejected; concurrent update cannot overwrite history.
DT-04 generated analysis remains separate from primary evidence, with no automatic promotion.
DT-05 workflow dispatch is correlated to snapshot and persistent receipt identities.
DT-06 customer package generated from authorized snapshot plus corpus; independently validate schemas, digest manifest, scope and portability.
DT-07 governance denies canonical writes and independent commitments while final Gate E3 is deferred.

This record is design doctrine; it neither establishes a deployed twin nor grants new agent authority.
