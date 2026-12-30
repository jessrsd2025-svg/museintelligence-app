# Muse · Execution record and remaining work

**30 December 2026 · Aequitas · feat/aequitas-072-b6a8**  
Base f9859d6 · Local browser behavior tested · Live Veritas acceptance HOLD

## Reproduce the local checks

From the app root, run `node --test scripts/veritas-prompt-window.test.mjs` with Node 24. For browser coverage, provide playwright-core in the test environment alongside the app dependencies and set CHROMIUM_PATH to the Chromium executable. Run `node scripts/veritas-browser.mjs`. This is an optional local test harness. The application has no new runtime dependency.

| Check | Result and limits |
|---|---|
| Existing prompt tests | 16 passed. Includes dispatch guards and simulated network behavior. |
| React client | Bundled from src/App.tsx with esbuild. TypeScript 5.9 strict client check passed. Earlier non-strict checks produced type narrowing errors in existing code. Full production build and server typecheck were outside this local run. |
| Mobile browser | Chromium at 360 × 780. One composer on Home XI and each of nine routes. Checked the default English and Hindi text against the preview, focus transfer and panel width. Assets and library index requests were simulated. |
| Stars I–IX | Selected all nine with Enter and Space on Home. Both languages populated drafts. No automatic dispatch. Original artwork remains separate. |
| Add Files | A synthetic Markdown filename reappeared in the dialog after reload. This run did not compare every byte or test corpus ingestion. |
| Submission | Shift+Enter sent nothing. Missing session produced HOLD. A test-only session marker allowed one intercepted POST for Enter and one for Send on Home. Both bodies matched the edited questions. Simulated HTTP 503 responses exercised the failure path. No provider answer was tested. |

## What remains for the evidence layer

- **I–II** support onboarding and comparison. Give each permitted excerpt its own source record. If a second source is missing, identify the gap.
- **III–V** connect discovery to bounded graph_read, explain the permitted OAuth scope and distinguish local retrieval from provider dispatch. Test which skills are actually discoverable. Keep source ownership and training consent separate from retrieval permission.
- **VI** is the first evidence integration. Use a clearly labeled local example such as vi-passage-01. Bind the selected star to the permitted line, claim, source ID, version, locator, UTC capture time, digest and evidence status. Display missing fields. The current star IDs identify questions only.
- **VII–IX** preserve uncertainty in translation, verify the measured value separately from a forecast through provenance_verify, and route unresolved claims to human review. No automatic promotion. The proposed nine-layer native SVG artwork and interactive evidence overlays remain outstanding. Preserve the OODA Owl, Earth, Aquintus eagle, bilingual labels and PNG fallback.
- **Documents, Gates, Market and GitHub** now offer page questions. No document, gate report, market feed or commit is automatically attached by this change. Verify the permitted source, date and revision before citing one. Keep sentiment separate from evidence.

## Library and MCP boundaries

AGENTS.md defines roles and recovery. Skills.md describes capability contracts. The proposed RAG-INDEX.md should explain how to resolve entries in the existing library index to passages, check their version and locator, and cite only authorized text. Similarity suggests candidates. It cannot prove a claim.

Use the existing five-tool vocabulary. graph_read and provenance_verify need authenticated discovery and independent read receipts. pc001_audit keeps prohibited predicates fail-closed with no substitution. propose_change stays separate from commit_proposal, which remains on HOLD. Gate E3 remains deferred and ACC-004 closed. This UI change makes no canonical graph writes.

Show blue SOURCE_REPORTED, gold GENERATED_ANALYSIS, white VERIFIED_FACT after human verification, and red hollow UNRESOLVED with text labels. Decorative stars convey no evidence status. For a future live read, record the request and response IDs, source locator, revision, passage digest, UTC and provenance receipt separately from the generated answer. Exclude credentials.
