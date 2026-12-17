# A Governed Runtime for Provenance, Dispatch, and Staged Ontology Evolution

**Companion to the runtime-layer `agents.md` · Research and acceptance specification · 2026-12-16 · Unpublished**

## Abstract

This paper proposes observable contracts for a governed agent runtime. It separates message delivery, successful execution, and permission to mutate canonical state. The design combines an authenticated task receipt, provenance-preserving document intake, a shared ontology interface, and an exact-payload authorization boundary. These are requirements to test, not claims about a deployed implementation.

## 1. Dispatch and receipts

A request should identify the authenticated sender, intended receiver, named operation, request ID, and input digest. The receiver should return a persistent acknowledgment linked to the same request ID. An execution result should carry its own receipt with the outcome and evidence link. Distinguish **queued**, **received**, **executed**, and **rejected**; a sender’s local queue or its own log entry cannot establish receipt. A receipt chain can show continuity of recorded events; it does not by itself prove that an event occurred at the intended receiver.

Start PT-SYNC-001 with one read-only `graph_read` task and compare sender and receiver records. Separately verify the actual Muse-to-Unmanned_News transport with the same receipt standard. A matching ID inside a local harness does not prove delivery across independently authenticated endpoints.

## 2. Paper and PDF intake

The arXiv-style paper-to-Markdown workflow (`Skills.md`) and READ/search belong above the SVG/MCP workspace. Add Files and staged WRITE belong below it. They should share the same ontology and evidence identifiers. A Markdown conversion is a derivative, not a replacement for the source PDF: preserve the original bytes and digest, paper version, page or section locators, and the relationship between extracted text and generated analysis. Flag extraction gaps instead of inventing citations.

Use the GSA RFI as the first integrated fixture. Verify that searching for “weak matches” returns the actual passage at page 3, §3.1, with its locator. Carry the same evidence ID into READ, the corresponding SVG element, and the staged proposal. A weak match or missing record is not adverse evidence.

## 3. Staging, authority, and review

`graph_read` retrieves; `provenance_verify` traces evidence; `pc001_audit` checks relationships; `propose_change` stages. Only `commit_proposal` is intended to change canonical state. While Gate E3 is locked, canonical changes must be denied. Approval must bind Jesse’s decision to the exact payload, action, and target, with expiration and single-use identification. A changed payload requires fresh approval. Prohibited causal relationships go to quarantine; recasting them as `RELATED_TO` does not clear the rule. Original-source evidence and prompt-generated proposals both carry provenance but remain distinctly classified.

## 4. Preregistered acceptance checks

| Check | Required observation |
|---|---|
| PT-SYNC-001 | Sender and receiver records share one request ID; receiver acknowledgment and execution receipt are distinguishable. |
| PROV-001 | Original PDF digest, source version, page locator, and passage are traceable from the Markdown derivative. |
| UI-001 | The intended ordering is visible and functional on desktop and mobile; READ, SVG, and staging return the same evidence ID. |
| E3-001 | Missing, expired, changed, or replayed approvals leave canonical state unchanged. Any positive write test uses an isolated store only. |
| PC-001 | Prohibited relationships are rejected and durably quarantined, not relabeled. |
| B4 | Generated summaries are visibly labeled and cannot be mistaken for source evidence. |

**All six checks were NOT RUN for this analysis.** A complete evidence bundle should connect the base commit, fixture digest, runtime build, commands, logs, and before/after state.

## 5. Conclusion

The first milestone is a reproducible, read-only receipt exchange, followed by the PDF-to-ontology fixture. Neither requires a live canonical write. Gate E3 stays locked; PC-001 remains fail-closed. No push, deployment, publication, or canonical write is proposed by this document.

**Source:** Aequitas research draft and JustAskGemini assessment supplied in Jesse’s December 16 attachment. See the companion situational-awareness analysis for the comparative evidence review.