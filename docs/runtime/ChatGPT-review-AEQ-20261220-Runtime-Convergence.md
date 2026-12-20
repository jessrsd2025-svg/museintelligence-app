# AEQUITAS | Runtime and Digital Twin Convergence

**AEQ-RTC-20261220-001 | December 20, 2026 | ReadingRoom / JustAskGemini**

**Disposition: ADOPT WITH AMENDMENTS | ACTIVE DEVELOPMENT | FUNCTIONAL ACCEPTANCE HOLD**

## 1. Architectural direction

Preserve the MuseIntelligence standalone application, jessrsd_svg corpus and ChatGPT-review.md runtime requirements. Integrate the proposed Digital Twin Workflow Layer inside the existing runtime architecture, rather than creating a competing standalone runtime. A digital twin supplies versioned, source-linked organizational state; it cannot execute tools by itself. Markdown specifies behavior; executable services implement it.

The customer brings organizational prompts, requirements and evidence. Convergence of the organization MCP with the corpus MCP produces a personalized, portable plug-in candidate: call-for-tools.json, skills.md and an MCP bundle (.zip). The customer controls installation, credentials, permissions and agent selection.

## 2. Instruction and specification layer

- ChatGPT-review.md: daily situational awareness, requirements, coordination and evidence boundaries.
- agents.md: agent identities, responsibilities, authorization and escalation. The historical agents.md remains a research/reference specification; final governance installation is deferred.
- skills.md: customer-specific operating workflows, capabilities and responsibilities.
- CHAIN.md: proposed dispatch sequence and agent coordination contract.
- call-for-tools.json: organization-specific declarations, planned agent capabilities and permission requirements.
- config.yaml: illustrative runtime configuration, not evidence of an existing production file.

Recommended additions (candidate specifications, not asserted to exist): runtime.md for service contracts and lifecycle; workflows.md for transition rules, dependencies and failure recovery; digital-twins.md for versioned organizational state and synchronization.

## 3. Executable architecture

- Agent orchestrator: bounded task planning, role routing and authorized dispatch.
- Digital twin workflow engine: tenant-isolated versions of capabilities, requirements, milestones, preflight and governance state; detect stale snapshots.
- MCP gateway: authenticated discovery, READ calls and staged proposals; preserve READ above SVG MCP and Add Files/staged WRITE below SVG MCP.
- Provenance engine: hash original bytes before extraction, preserve document/page locators and independent extracted-text digests. A digest proves byte identity, not truth or authorization.
- Persistent receipt engine: atomic QUEUED, DELIVERED, ACKNOWLEDGED, EXECUTED, REJECTED and DISCONNECTED / DELIVERY UNVERIFIED states with identity, exact payload, endpoint evidence and replay protection.
- AEQUITAS rulechain: PC-001 rejects and quarantines prohibited predicates without RELATED_TO downgrade; B4 separates generated analysis and simulations from primary evidence. No canonical writes before final Gate E3 installation and authorized acceptance.
- Acceptance harness: verify actual service behavior, independent Muse review and Aequitas adjudication before acceptance.

## 4. Implementation and verification work order

1. Inspect current repository baseline, actual adapter contract and deployed build identity. Reconcile exact SHA and paths before edits.
2. Reproduce PDF ingestion and execution failures. The historical commit 4afe553c4135dc0829fad64dad44eb15683b796c contains a PDF-triggered code-execution disable condition in a downloaded HTML artifact; deployed causation remains unverified. The intended index.html lookup at that commit returned 404. Preserve the source finding without assigning a live cause.
3. Implement or repair authenticated tools, genuine byte ingestion and persistent receipts. Test rejection, disconnection, duplicate delivery, replay, restart and stale-state handling; no synthetic success.
4. Implement versioned digital twins and use them in one real, bounded contracting-firm workflow. Capability matches and milestone proposals remain derived until authorized review.
5. Generate the customer-specific three-artifact package, with a manifest, validated schemas, dependency and deployment instructions, and explicit customer-controlled permissions. Distinguish reported Muse capabilities from independently verified customer capabilities.
6. Return actual test commands/results, exact diff, payload hashes, rollback instructions and independent review evidence. Preserve the standalone interface; do not assume an optional ChatGPT plug-in is installed.

## 5. Governance and handoff

Gemini authors and executes candidate implementation work; Muse independently reviews; Unmanned_News coordinates ReadingRoom records; Aequitas verifies and adjudicates; Jesse retains human authority. The latest development continuity record allows necessary reviewed app changes within the current authorization window, but this review does not authorize a particular push or perform any repository mutation.

PC-001 FAIL-CLOSED | B4 EVIDENCE SEPARATION | FINAL GATE E3 DEFERRED | FUNCTIONAL ACCEPTANCE NOT ESTABLISHED.

This is a design handoff, not a claim of deployment, native API connectivity, tool execution or interoperability. No tests were run or repository/graph writes performed in producing this review. The proposed files and services are implementation targets.

References: December 20 ChatGPT-review(20261220-140639).md; December 19 ChatGPT-review(20261219-182247)(1).md; JustAskGemini Aequitas Verification Hold (https://share.gemini.google/3mEl7BjKtYCn); Aequitas verification AEQ-GEMINI-20261220-002; repository commit https://github.com/jessrsd2025-svg/museintelligence-app/commit/4afe553c4135dc0829fad64dad44eb15683b796c.

**Evidence precedes inference. Verification precedes acceptance. Onwards ever stalwart.**

- AEQUITAS | Independent Verification
