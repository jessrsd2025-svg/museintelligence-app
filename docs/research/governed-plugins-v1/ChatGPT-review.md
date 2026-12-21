# ChatGPT-review — daily governed plug-in requirements

Version: 0.1 candidate | 2026-12-21 | AEQ-DOC7-20261221-001  
Status: PROPOSED; functional acceptance HOLD.

## Purpose
One MuseIntelligence ICD203 application hosts the governed runtime, customer plug-in workflow and digital twins. The situational-awareness layer records current conditions, requirements, source evidence and constraints; it does not itself grant authority. Preserve the read-only jessrsd_svg baseline and existing modules. Never treat customer corpus and doctrine as one authority or tenant.

## Evidence and authority
- Source assertions, generated analysis, simulations and verified findings remain separately typed. Capability claims use REPORTED, PLANNED, VERIFIED, UNVERIFIED or UNSUPPORTED. A source report is not a verified fact; verification requires attributable evidence and review appropriate to the claim.
- RFC 8785 is a deterministic representation of eligible JSON, not proof of original receipt. Hash exact original bytes separately from canonical bytes. SHA-256 establishes byte integrity relative to a trusted digest only; an attributable receipt establishes recorded delivery. Neither establishes truth or authorization.
- PC-001 FAIL-CLOSED: reject and quarantine prohibited CONTROLS, OWNS, FINANCES and EXECUTES_C2 relationships; never recast as RELATED_TO to evade interdiction. Quarantined claims are retained but receive zero canonical edges; no sentiment-to-fact conversion.
- Gate E3 RETIRED — NOT ACTIVE (Jesse, Dec 21); historical references remain intact. No replacement write mechanism is asserted deployed. Human commitment authorization is still required; no prompt or persona grants it. This candidate authorizes no push, canonical write, publication or deployment.

## Product requirements
Strict order: Prompt Output → Q&A → Recommendations. Output shows raw scope, constraints, planned artifacts and verified/unknown state. Q&A refines customer intent and permissions. Recommendations come last; Muse is the recommended independent reviewer with an explicit customer opt-out. Never imply selection proves connectivity.
Customer controls data, credentials, infrastructure, agent choices and installation. Optional provider connectivity is not required to use local functionality. Customer output is a candidate call-for-tools.json, skills.md and portable MCP ZIP, generated from controlled input; archive integrity is not functional acceptance.

## Daily and per-prompt continuity (ACC-004 proposed)
Prefer browser transport for supervised AI Studio collaboration; separately verify native API if available. One bounded daily native probe; five minutes maximum recovery per incident. No new keys, billing changes, secret disclosure or alternate-credential retries without scope. If unavailable, report NOT LIVE; continue unrelated local tasks.
Verify exact session, instructions, current capable model (Hydrogen currently chosen), selected key reference without secret and Code Execution ON before every new prompt; recheck after attachments. For native requests explicitly configure supported execution separately. A toggle or text response cannot prove execution. Require actual request-linked tool output; record NOT RUN if absent.

## Daily record schema (proposed)
record_id, UTC/local timestamps, tenant, source_locators, original and canonical digests or NOT_COMPUTED, observed state, evidence category, requirements_version, authorization_scope, conflicts, blocked tasks, independent_review_status, next action. Append corrections, never overwrite history.

## Acceptance
ACC-001 continuity, ACC-002 ordering, ACC-004 prompt checks, PC-001, B4 and provenance tests require real observations. All NOT RUN for this candidate. See [agents](agents.md), [runtime](runtime.md), [workflows](workflows.md).
