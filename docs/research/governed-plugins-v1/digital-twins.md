# Digital twins — pre-flight validation shadows

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Scope
One MuseIntelligence runtime contains modular customer-controlled workflow shadows. They represent and check organizational/procedural state; never a substitute human, signer, contracting official or source of canonical truth. The twin cannot create commitments, transfer credentials, promote claims, alter policies or change the canonical graph autonomously.

| Twin type | Model content | Allowed output |
|---|---|---|
| Enterprise | Tenant, organization, workflow ownership and boundaries | Capability/permission gap report |
| Contract | Source-linked requirements, clauses and locators | Checklist and proposed clarification |
| Milestone | Dates, dependencies, status with evidence | Exception and stale-state alerts |
| Workflow/pre-flight | Ordered procedural steps, inputs, tool requirements | Validation and staged proposal |
| Governance | Policy version, review boundary, required evidence | Denial, escalation, review checklist |

Model procedural interfaces only; no claim of legal compliance, contract acceptance or certification. Human owner verifies source and approves commitments. Domain data and jessrsd_svg doctrine remain logically isolated, reconciled via evidence IDs, not wholesale corpus copying or credential sharing.

## Snapshot and synchronization contract (proposed)
twin_id, type, tenant_id, version, parent_version, authoritative_source_refs, source_byte_digests, source_versions, retrieval_times, locator, validity window, policy_version, simulation_flag, derived_fields, freshness_state (CURRENT/STALE/UNKNOWN/CONFLICT), evidence_grade, permitted_operations, owner_principal, last_verified_receipt. Changes append a new version; no overwrite of evidence. Every derived or simulated output labeled as such.
Sync uses read-only retrieval with pinned version/locator and independently evaluated byte digest. A digest does not prove original receipt or truth. Conflict or stale/unknown state blocks dependent actions; no silent merge. Authoritative change invalidates affected proposals; rerun checks.
Pre-flight verifies current source, required fields, unresolved dependencies, tool manifest, role permissions and PC-001 policy. Return validated candidate or reject/quarantine with reason. No prohibited graph edges or RELATED_TO downgrade. Human authority required for any commitment; Gate E3 retired, not active.

## Customer interoperability
Local/open-source workflow can operate offline. Optional approved frontier providers receive only explicitly scoped, minimized payloads via controlled transfer; browser/native connectivity is not air-gap certification. Credentials stay customer-controlled, never in exported JSON/Markdown/ZIP. Provide review, revoke, shutdown and uninstall procedures. No claim of an operational plug-in until app-generated bundle and isolated-host acceptance verified.

## Acceptance
Create two tenant fixtures; prove isolation; stale source, locator mismatch, conflicting sources, invalid hash, prohibited relationship, autonomous signer attempt, duplicate staging, provider loss; assert no unauthorized side effects and attributable receipts. Test isolated rollback and recovery. MH/RC/CONV/MCP-AT/ACC NOT RUN; HOLD.
