# Skills — customer capability and workflow contract

Version: 0.1 candidate | 2026-12-21 | Status: PROPOSED; HOLD.

## Capability template
Each customer skill records skill_id, version, intended task, tenant, authorized roles, named declared tool, input schema, sources, permitted READ/stage operations, risk level, data crossing boundary, required evidence, limits/timeouts, escalation, output schema, receipt and test cases. Capability labels: REPORTED, PLANNED, VERIFIED, UNVERIFIED, UNSUPPORTED. No selection equals live connection.

## Initial skill families
| Skill family | Input / output | Permitted scope |
|---|---|---|
| Source intake and retrieval | File bytes or source locator → extraction derivative, evidence ID and source locator | Read-only source, quarantine incomplete evidence |
| Provenance review | Evidence IDs and hashes → verification receipt | READ only |
| Relationship interdiction | Candidate predicate and evidence → reject/quarantine or stage eligibility | PC-001 fail-closed, no canonical promotion |
| Workflow shadow | Customer-defined procedure and twin snapshot → gap report and proposed steps | Stage only; no signatures |
| Package preparation | Controlled customer fixture → candidate tool JSON, skills Markdown, MCP ZIP | Isolated fixture; no automatic install |
| Continuity monitoring | Named provider and request ID → health/receipt or visible NOT LIVE | No secret exposure or unauthorized recovery |

App README reports .md, .txt and .json ingestion; PDF refused until extraction implemented. Preserve original bytes, source version, page/section locators and extraction gaps; PDF derivative is not original. Do not mark reported GSA PDF failure resolved until actual ingestion/search verified.
Sequence Prompt Output → Q&A → Recommendations. Recommend Muse independent review with explicit opt-out; customer retains selection and credentials.
Twin reviewers check source digest, locator, scope, freshness and conflicts before staging. They cannot validate by self-assertion alone.

## Outputs and test contract
call-for-tools.json lists only declared candidate capabilities, schemas, scopes, opt-out and required evidence; no credentials. skills.md describes human-readable permitted workflows. Portable MCP ZIP includes package manifest, declared host prerequisites, configuration placeholders, executable components if actually present, verification tests, limitations and revocation/uninstall steps. No claim of executable MCP if server missing.
Test app-generated packaging from controlled customer fixture; exact file hashes, JSON/Markdown agreement, isolated-host installation, discovery and negative authorization tests. Previous integrity results do not establish current functionality. ACC-002 and MCP-AT NOT RUN. See [runtime](runtime.md).
