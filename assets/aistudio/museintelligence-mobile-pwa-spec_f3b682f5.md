# MuseIntelligence — Mobile PWA Specification

## Document control

- **Spec file:** museintelligence-mobile-pwa-spec.md (this file)
- **Status:** SOURCE_REPORTED / GENERATED_ANALYSIS. Human-reviewed: no. Nothing in this spec is a verified fact until the Human Supervisor signs off at Gate E3.
- **Prepared:** 2026-12-01, for Gemini 4 Hydrogen in Google AI Studio.
- **Human Supervisor:** Jesse Marshall.
- **Target:** a free installable Progressive Web App (PWA) for Android and iPhone — the mobile version of the MuseIntelligence ICD203 app.
- **Out of scope for this spec:** the app stores (Google Play, Apple App Store), native code, any new feature beyond making the existing 8 pages, the DeFi tracker, and the full-markdown Library mobile-installable.

## 1. Purpose and scope

### 1.1 What this is

MuseIntelligence as a free installable PWA for Android and iPhone. The same ICD203 governance/observation app that runs as a Python web app, rebuilt mobile-first so Jesse can open it from his phone, install it to the home screen, and use it offline for the app shell. No app store, no fees, no account, no paywall, no subscription. The PWA installs from the browser (Add to Home Screen) on Android (Chrome) and iPhone (Safari 16.4+).

The app is an observation and governance dashboard. It shows sources, renderings, provenance, quarantine, the 18-gate checklist, market-sentiment envelopes, and GitHub pin-and-fetch (TOOL-GH-01). It is read-only by design. It does not trade, does not publish, does not execute, and does not host a live model on the phone.

The app also carries the full library: EVERY markdown document from BOTH GitHub repositories — 605 files, 27,835,206 bytes (app repo 21 files, library repo 584 files) — readable in the app in a Library section (§2.10, §4.5). No markdown is left out. This is the highest-priority content requirement in this spec. README.md and AGENTS.md (app repo root) are the highest-priority documents inside it, pinned at the top of the Library in a "Start here" section.

### 1.2 What this is NOT

- Not a native app. There is no Swift/Kotlin/Flutter code, no App Store or Play Store listing, and no store review.
- Not a trading app. The DeFi tracker observes market signals only (TOOL-MKT-01, SENTIMENT_ONLY). It never places an order, never holds a key, and never moves funds.
- Not a live model host. The Qwen/Qwen2.5-7B-Instruct runtime model does not run on the phone. The model status in the app reads "Unavailable — model commit SHA is not pinned" and the PWA must show that honestly, not hide it.
- Not a new feature build. This spec covers only the PWA conversion of the existing 8 pages plus the DeFi tracker section and the full-markdown Library (§4.5). No new endpoint, no new write action, no new feature beyond rendering the repos' existing markdowns on the phone.

### 1.3 How it is built

Gemini 4 Hydrogen in Google AI Studio builds the PWA from this spec, the same way it built the MuseIntelligence ICD203 web app. The build input is this spec plus the live app pages (the dashboard snapshot), the DeFi tracker skill, and the markdown inventory (museintelligence-markdown-inventory.md — 605 files across both repos, measured from fresh clones at app @ 4876c021 and library @ e274753). The output is a mobile web app served over HTTPS (the AI Studio app URL), with a web app manifest and a service worker, satisfying the install criteria on Android and iPhone.

## 2. The 8 pages, mobile-first

The PWA has the same 8 pages as the web app, in the same order: Dashboard, Documents, Renderings, Provenance, Quarantine, Gates, Market, GitHub. A new DeFi section is added to the Market page (see §4.3). A Library page is added (§2.10, §4.5) that lists and renders EVERY markdown from both repos — 605 files, with README.md and AGENTS.md pinned first. The Documents and Renderings pages link into the Library. All pages are single-column, 390px-first, with no horizontal overflow. Navigation is a bottom tab bar (thumb-reach) plus the existing top nav title. Every page is read-only except the two existing validation/fetch forms, which are kept but clearly labelled (see §2.7, §2.8).

Styling must match the web app: navy nav (#1a1a2e), cream background (#fdfdf8), link blue (#9ecbff), body text #1a1a1a, pass green (#0a6e0a), fail red (#b00020), manual amber (#8a6d00). Cards use a 1px #ccc border, 6px radius, 12px padding. Tables use collapsed borders with #eee header background.

### 2.1 Dashboard (/)

Four cards, stacked single-column, in this order: Observe, Orient, Decide, Act. Followed by the epistemic footer.

- **Observe card:** "2 source(s) registered." Links to Documents and Provenance. On mobile, the two links are full-width tap targets.
- **Orient card:** the six-tier governance precedence (Human-Approved Policy > AGENTS.md > AEQUITAS Gate > Task Contract > CHAIN.md Dispatch > Model Preference) and the modes (Spatial, Convergent). On mobile, render the precedence as a vertical list, not a single long line.
- **Decide card:** the 18-gate checklist result ("11 passed, 6 failed, 1 manual — 18 gates total (exit 1)") with a link to run the checklist, the quarantined-claims count ("Quarantined claims: 1 — see Quarantine"), and the model status. The model status must read exactly: "Unavailable — model commit SHA is not pinned: the configuration holds the placeholder 'to be pinned at build time'. Resolve and pin the SHA at build time via the TOOL-GH-01 flow (pin_commit_sha / verify_ref) before the model can load." Do not shorten or soften this. Do not hide it behind a tap.
- **Act card:** "2 rendering(s) built." Links to Renderings and "Build the example rendering".
- **Library card:** "Library — all 605 documents from both repos." A prominent card linking to the Library (§2.10), showing the per-repo counts (app repo 21, library repo 584) and the "Start here" pair (README.md and AGENTS.md). This card is the front door to the full library; it sits directly below the Act card.
- **Footer:** "All claims are SOURCE_REPORTED until a human reviews the source. Nothing here assigns VERIFIED_FACT."

The "Run the checklist" and "Build the example rendering" links are existing GET endpoints that write/run on the server. They are a known open design question (GET endpoints that write). In the PWA, show them visibly but disabled/inert with a note ("Runs on the server, not from the phone — use the desktop app to run the checklist") OR leave them as links with a clear warning. Do NOT add a new POST/run endpoint. Do NOT make the phone silently trigger a server-side write.

### 2.2 Documents (/documents)

"Ingested sources, each registered with source_id, source_locator and retrieval_timestamp. Ingest is done with museintelligence.ingest; .pdf is refused until text extraction is implemented."

A table with columns: source_id, locator, retrieved, kind, sha256. Two sources:
- SRC-GEMINI-ICD203-2026-11-23 — conversation — retrieved 2026-11-23T00:00:00Z.
- SRC-ICD203-RENDERING-2026-11-23 — document — retrieved 2026-11-23T00:00:00Z — sha256 b5f1efb7cbcd8ea1…

Mobile: the table must stack. Each source becomes a card with labelled rows (Source ID, Locator, Retrieved, Kind, SHA-256) instead of a wide table. The sha256 is shown truncated with an ellipsis, full value on tap (copy). The "Stored files" list (.gitkeep) follows.

The page links prominently into the Library (§2.10): "Browse all 605 documents in the Library". The Documents page shows the two registered ingest sources; it is not the whole library — the full document set lives in the Library.

### 2.3 Renderings (/renderings)

"Renderings in the Renderings.md canonical format (index with anchors, sections, entity/link indexes, rendering notes)."

A list of the two built renderings:
- museintelligence-icd203-gemini-spec.md
- museintelligence-icd203-gemini.md

Each is a link to the rendering text. On mobile, each rendering opens as a readable single-column document (no wide code blocks; long lines wrap or scroll horizontally inside the block only, never the page). The "Build the example rendering" link is shown inert with the same note as §2.1.

The page links prominently into the Library (§2.10): "Browse all 605 documents in the Library". The two built renderings are the app's own renderings; the full set of readable documents (specs, papers, governance, the DeFi skill, the 580 blog posts) lives in the Library.

### 2.4 Provenance (/provenance)

"Every source object carries a source_id, a stable source_locator, and a UTC retrieval_timestamp. A payload lacking any of the three is INCOMPLETE_PROVENANCE and is refused at ingest."

A table with columns: source_id, locator, retrieved, human-reviewed, sha256 (canonical content). The same two sources as Documents; both human-reviewed: no. The second source carries the full sha256 b5f1efb7cbcd8ea11e7ae07f53a3b30b96a69cfa492a7ebd7520ef2be9b48563.

Mobile: stack the table into per-source cards (same pattern as §2.2). The "human-reviewed: no" value must be visible, not hidden.

### 2.5 Quarantine (/quarantine)

One quarantined claim card:
- **CLAIM-RUBYGEMS-AI-SWARM-2026** — "Autonomous agents uploaded 2,000 malicious packages, bypassed email verification, probed CDN caching, and achieved RCE via RubyDoc."
- Tags: QUARANTINED, SOURCE_REPORTED.
- Reason: "Non-evidentiary narrative quarantined: speculative involvement claims and breach assertions are not source evidence. The verified grounding is kept separate: automated agent scripts interacted with the RubyGems platform, bypassed email verification with disposable accounts, manipulated RubyDoc pipelines, and probed CDN caching headers."
- Temporal reference: May 2026.
- Source: SRC-YOUTUBE-TRANSCRIPT — YouTube transcript – Emma Explains AI — retrieved 2026-09-20T11:57:00Z.
- Footer: "Human review is required before any promotion. This item is never settled fact."

Mobile: the card is already a single-column card; keep it as-is. The quarantine reason text must not be truncated.

### 2.6 Gates (/gates)

The 18-gate acceptance checklist. The page shows the full results table (all 18 gates with Gate, Name, Status, Note, Findings) after a run, or "The 18-gate acceptance checklist has not been run in this session" with a "Run the checklist now" link before a run.

The web-UI run result (the reference result the PWA must display) is: **11 passed, 6 failed, 1 manual — 18 gates total (exit 1).**

| Gate | Name | Status |
| A1 | Immutable Identifiers | PASS |
| A2 | Deterministic Canonicalization (RFC 8785) | PASS |
| A3 | Pinned Dependencies | FAIL |
| A4 | Source Decomposition | PASS |
| B1 | No Silent Upgrades | FAIL |
| B2 | Market & Oracle Containment | PASS |
| B3 | OCR & Schema Hygiene | FAIL |
| B4 | Summary Isolation | FAIL |
| C1 | Zero Autonomous Mutations | FAIL |
| C2 | Non-Causal Edges Only | FAIL |
| C3 | Spatial Non-Navigability | PASS |
| C4 | Visual Grammar Alignment | PASS |
| D1 | No Skill Smells | PASS |
| D2 | Context vs. Authorization Separation | MANUAL |
| D3 | Air-Gap & Telemetry Safety | PASS |
| E1 | Deterministic Routing | PASS |
| E2 | Audit Trail Completeness | PASS |
| E3 | Human Sign-Off | PASS |

The 6 failures (A3, B1, B3, B4, C1, C2) are all findings inside docs/wordpress-posts.md — the verbatim blog archive file — not app code. The Gates page must carry a short note explaining this, so the failures are not misread as broken app code: "The 6 failures are findings inside docs/wordpress-posts.md (the verbatim blog archive). The repo's own linter run with --exclude docs gives 17 passed / 0 failed / 1 manual (D2)." D2 is MANUAL by design (Human Supervisor adjudication). E3 passes in the live tree because the signed approval record exists in agents/registry.yaml; E3 is a manual gate in principle and requires Human Supervisor sign-off before any promotion.

Mobile: the 18-gate table must stack. Each gate becomes a card (or an expandable row) with Gate ID, Name, Status (colour-coded PASS/FAIL/MANUAL), Note, and Findings. The Findings text (which names the archive file and line numbers) must be readable and copyable. Do NOT show a wide desktop table that forces horizontal scrolling. The "Run the checklist now" link is shown inert with the same note as §2.1 (it runs on the server, not from the phone).

### 2.7 Market / Sentiment (/market)

"Market-sentiment envelopes are crowd-sentiment snapshots — never event evidence. SENTIMENT_ONLY, graph_mutation_authorized is false, human_review_required is true, confidence_weight is 0.0."

The page shows "Example envelope valid." (validated against the JSON Schema) and the example envelope JSON (EXAMPLE-MARKET-002, provider example.invalid, implied_probability_float 0.62, liquidity_depth_usd 125000.0, all 11 required fields plus tool_id TOOL-MKT-01).

The "Validate an envelope" form (a textarea for envelope JSON and a "Validate envelope" submit) is kept. It validates an envelope the user pastes — validation only. It does not publish, does not trade, and does not write to the graph. On mobile, the textarea is full-width and the submit button is a full-width 44px+ tap target.

The DeFi tracker section is added to this page (see §4.3).

### 2.8 GitHub — TOOL-GH-01 (/github)

"All GitHub reads go through TOOL-GH-01 (tools/github_call.py): pin a ref to a commit SHA, then fetch only at that SHA. Branch names are refused. commit_sha is the anchor; branch names are not."

The page shows a "Run the offline self-test" link and a "Pin and fetch" form with three fields: Repo (owner/name, prefilled psf/requests), Ref (tag or 40-hex SHA — branch names are refused, prefilled v2.32.3), Path (prefilled LICENSE), and a submit button. The form is a read-only fetch at a pinned SHA. It does not write, publish, or mutate.

Mobile: the form fields stack vertically, each full-width, with labels above the inputs. The submit button is full-width, 44px+ tall. The "commit_sha is the anchor; branch names are not" rule is shown as a visible note above the form.

### 2.9 Navigation (all pages)

- A top bar with the app title "MuseIntelligence ICD203" and a bottom tab bar with the 8 pages in order (Dashboard, Documents, Renderings, Provenance, Quarantine, Gates, Market, GitHub). The bottom tab bar is thumb-reach (fixed to the bottom, 56px+ tall, each tab a 44px+ tap target).
- The active page is highlighted in the tab bar.
- A back/forward gesture is not required; the tab bar is the primary navigation.
- The app title in the top bar is a link to the Dashboard.
- The Library (§2.10) is one tap away from the Dashboard (Library card), from the Documents and Renderings pages, and from a "Library" link in the top bar. The bottom tab bar keeps the 8 pages; the Library is reached from the top bar and the Dashboard card, not by crowding a ninth tab into the bar (9 tabs at 390px would break the 44px tap-target rule in §3.5).

### 2.10 Library / Read — all markdowns (see §4.5)

The Library page lists and renders EVERY markdown document from both repos — 605 files (app repo 21, library repo 584), 27,835,206 bytes. It is the highest-priority content in the app. The full requirement is in §4.5; the page structure is:

- **"Start here" section, pinned at the top.** Two documents, in this order: (1) README.md (app repo root, 10,172 bytes) — the entry point / overview, rendered in full; (2) AGENTS.md (app repo root, 207,745 bytes, 838 lines) — the constitution (Tier 2 governance). AGENTS.md renders with a table of contents / section jump list, collapsible sections, in-document search, and its §15 index made searchable and paginated — never a single unbroken 207 KB scroll. Both carry their source/provenance line (repo, path, commit) and both stay SOURCE_REPORTED until Human Supervisor sign-off at E3.
- **App repo group.** The remaining 19 app-repo markdowns, grouped: Specs & renderings (the ICD203 spec, the rendering, agents.md), Papers (AEQUITAS, crypto policy tracker, LangChain Deep Agents), Docs (Neo4j migration, blog ontology, governance reconciliation, acceptance report, repository-map review), Governance (PC-001 amendment, policy conflict register), Skills (DeFi tracker skill), Wiki & roadmap (wiki/index.md, ROADMAP.md, quarantine.md), and the archive (docs/wordpress-posts.md, 13,689,381 bytes — listed, not rendered as one page; the readable units are the 580 individual post files in the library repo).
- **Library repo group.** The 580 blog posts, grouped by year then month (2023: 1; 2024: 202; 2025: 204; 2026: 173), plus the library's own AGENTS.md, README.md, MODEL_CONTEXT_PROTOCOL.md, and COLLABORATION.md. Each post shows its title and date; tapping a post opens the full post.
- **Search.** A search box at the top of the Library that searches titles across all 605 documents and, where feasible, full text. The library index.json (580 entries: title, date, url, source_id, source_locator, path, retrieval_timestamp) is the browse/search index for the blog posts; the app-repo documents are indexed by path and title. Search must find a known title from each repo.
- **Per-document rendering.** Each document renders as readable mobile HTML (headings, lists, tables stacked into cards, code blocks scrollable inside the block, links preserved). The app renders the markdown content itself; it does not link out to the repo as the only way to read a document. Every document page shows a source/provenance line (repo, path, commit) and the SOURCE_REPORTED tag.
- **Offline.** The Library index is cached with the app shell, so the Library browses offline. Documents the user opens are cached on open (cache-on-open) and read offline with a cached timestamp and an offline banner (§3.2). The PWA does NOT bundle all 27,835,206 bytes in the initial install.

## 3. PWA requirements (the technical core)

### 3.1 Web app manifest (manifest.json)

Gemini must produce a manifest.json served from the app root with these fields (values exact unless marked as to be generated):

- `name`: "MuseIntelligence"
- `short_name`: "MuseIntel" (used on the home screen; 10 characters, fits under an icon label)
- `description`: "MuseIntelligence ICD203 — a free governance and observation dashboard for onchain finance: sources, provenance, quarantine, the 18-gate checklist, market sentiment, and the DeFi tracker."
- `start_url`: "/" (or the app root path; must be the Dashboard)
- `scope`: "/" (or the app root path)
- `display`: "standalone" (no browser chrome when launched from the home screen)
- `orientation`: "portrait-primary" (the app is designed portrait-first; allow rotation but do not require landscape)
- `background_color`: "#fdfdf8" (the app's cream background — shown while the app loads)
- `theme_color`: "#1a1a2e" (the app's navy — colours the status bar / browser chrome)
- `icons`: at least two sizes, both maskable:
  - 192x192 PNG, purpose "any maskable"
  - 512x512 PNG, purpose "any maskable"
  - (Optional but recommended: a 192x192 and a 512x512 with purpose "any" as well, for older install flows.)
- `categories`: ["finance", "productivity", "news"] (informational only; the app is not listed in a store)
- `lang`: "en"

The icon: there is no icon asset in the repo today. Gemini must create one — a simple, flat mark on the navy (#1a1a2e) background, readable at 48px. Suggested: a white/cream network/graph motif (connected nodes) or the letters "MI" in the app's cream (#fdfdf8). Do not use a photograph, do not use the WordPress media library (it is full), and do not hotlink an image from another site. The icon must be a file in the app (PNG at 192 and 512), not a remote URL.

The manifest must be linked from every page: `<link rel="manifest" href="/manifest.json">`. The manifest must be served with content-type `application/manifest+json` (or `application/json`).

### 3.2 Service worker (sw.js)

Gemini must produce a service worker (sw.js) registered from the app root, with these behaviours:

- **App shell, cache-first.** Cache the app shell on install: the 8 page shells, the shared stylesheet, the manifest, and the icons. Serve the shell from the cache first, then update the cache in the background (stale-while-revalidate for the shell is acceptable; cache-first is acceptable). The shell must load offline.
- **Data pages, network-first.** The content of the pages (gate results, documents, provenance, market envelopes) is served network-first: try the network, fall back to the cache only if the network is unavailable. Never serve a cached data page as if it were fresh — a cached data page must be labelled with its cached timestamp ("Last updated: <timestamp> — showing cached copy").
- **Gate results must never be served stale as current.** The 18-gate results are a point-in-time run. The service worker must NOT cache a gate-results page and present it as the current result. If the Gates page is served from cache (offline), it must show a banner: "Offline — showing the gate results from <timestamp>. Re-run the checklist when back online; do not treat these as current." The "Run the checklist" action is server-side and is not available offline.
- **Markdown index and opened documents, cache-on-open.** The Library index (the library index.json plus the app-repo document list) is cached with the app shell so the Library browses offline. Each markdown document is fetched on demand from the public repos and cached when the user opens it (cache-on-open), so a document the user has opened reads offline. The PWA must NOT bundle all 605 markdowns (27,835,206 bytes, about 26.5 MiB) in the initial install — the initial bundle is the shell plus the index; the documents load on demand. Gemini must state the initial bundle size and the on-demand size in the build report. A cached document is labelled with its cached timestamp and the offline banner when served from cache.
- **Offline fallback page.** If the user opens the app with no network and no cached copy of the requested page, show an offline fallback page: the app title, a short message ("You are offline. The app shell and your last cached pages are available."), and links to the cached pages. The fallback page must itself be cached.
- **Cache versioning.** The cache name must include a version (e.g., `museintelligence-v1`). On a new service-worker version, the old cache is deleted on activate. The version is bumped whenever the shell or the manifest changes.
- **Scope.** The service worker scope is the app root (`/`), so it covers all 8 pages. It must not claim a broader scope.
- **No background sync, no push, no background execution.** The service worker does not sync in the background, does not push notifications, and does not run the model or the gates. It only caches and serves. (See §3.3 for the iOS push limitation.)

Registration: register the service worker from the main page script with a scope of the app root, and log registration success/failure to the console (for debugging). If registration fails (e.g., the page is served over plain HTTP), the app must still work as a normal website — it just is not installable. The app must never show a broken install prompt if the service worker failed.

### 3.3 Installability (Android and iPhone)

The PWA must satisfy the install criteria on both platforms:

- **Android (Chrome):** a valid manifest (name, short_name, icons 192 + 512, start_url, display standalone), a registered service worker with a fetch handler, and HTTPS. When these are met, Chrome shows an install prompt (beforeinstallprompt) and the app can be added to the home screen. The PWA must handle the beforeinstallprompt event and show its own install button (labelled "Install MuseIntelligence") in addition to the browser prompt.
- **iPhone (Safari 16.4+):** a valid manifest and a service worker are supported. Safari does NOT fire beforeinstallprompt — there is no in-app install prompt on iOS. The user installs via Share > Add to Home Screen. The PWA must therefore show an iOS-specific install hint (a short, dismissible card on first visit from an iPhone: "To install: tap Share, then Add to Home Screen"). Do NOT show a fake install button on iOS that does nothing.
- **iOS limits, stated honestly:**
  - Push notifications on iOS PWAs are limited: Web Push on iOS 16.4+ requires the app to be added to the Home Screen first, and notification delivery is less reliable than native. The MuseIntelligence PWA does NOT use push notifications at all (there is nothing to push — it is a read-only dashboard), so this limit does not affect the app. Do not add push.
  - Service worker storage on iOS can be evicted under storage pressure; the app must re-cache the shell on next visit and must not assume the cache persists forever.
  - iOS Safari does not support every PWA API that Chrome does. The PWA must use only the baseline APIs (manifest, service worker, cache) and must not depend on APIs that are Chrome-only.
  - The app must work in Safari as a website even if the user never installs it.

### 3.4 HTTPS

The PWA must be served over HTTPS. The AI Studio app URL is HTTPS, which satisfies this. A local server on 127.0.0.1 is NOT installable as a PWA on a phone — the phone cannot reach the developer's localhost, and plain HTTP is not a secure context for installability (localhost is a secure context only on the same machine). Do not claim the PWA can be installed from a local 127.0.0.1 server. The installable URL is the HTTPS-hosted app (AI Studio or a hosted static copy).

### 3.5 Responsive layout (390px-first)

- Design mobile-first at 390px width (iPhone 12/13/14 and typical Android). The layout must have no horizontal overflow at 390px, 360px, and 768px widths.
- Single column. Content max-width 900px on desktop, full-width with 16px side padding on mobile.
- Touch targets: every link, button, tab, and form control is at least 44px tall and 44px wide. Adjacent targets have at least 8px of spacing.
- Type: body text at least 16px (so iOS Safari does not zoom on input focus); headings scale down on mobile (h1 1.4em, h2 1.15em at 390px). Line length is readable; long code/sha values wrap or scroll inside their own block, never the page.
- Tables stack into cards on mobile (see §2.2, §2.4, §2.6). No wide desktop table is shown as-is on a phone.
- The 18-gate table stacks into per-gate cards (see §2.6).
- The example envelope JSON pre block scrolls horizontally inside the block on mobile (it is code, not prose) and does not widen the page.
- The bottom tab bar is fixed, 56px+ tall, and does not overlap content (the page has bottom padding equal to the tab bar height plus safe-area inset).
- Safe-area insets: respect env(safe-area-inset-bottom) for the tab bar and env(safe-area-inset-top) for the top bar, so the app is not hidden behind the iPhone home indicator or notch.
- Colour contrast: body text #1a1a1a on #fdfdf8, nav links #9ecbff on #1a1a2e, pass/fail/manual colours as in the web app. All meet WCAG AA contrast for normal text.
- No horizontal scrolling of the page. No content is cut off at the right edge at 390px.

## 4. Content to include

### 4.1 The 18-gate checklist (live results)

The Gates page (§2.6) shows the web-UI run result (11 passed, 6 failed, 1 manual — 18 gates total, exit 1) with the per-gate table and the archive-file note. The Dashboard Decide card shows the same summary line. The PWA does not re-run the gates on the phone; it displays the last run result with its timestamp. A cached gate result is always labelled with its timestamp and the offline banner (§3.2) when served from cache.

### 4.2 Model status (honest)

The model status reads "Unavailable — model commit SHA is not pinned" on the Dashboard Decide card and anywhere else the model is referenced. The Qwen/Qwen2.5-7B-Instruct runtime model pin candidate (a09a3545…) is UNAPPLIED and needs Human Supervisor approval plus D2/E3 sign-off before the model can load. The PWA must not claim the model is live, must not show a chat/generate box, and must not attempt to load model weights on the phone (15.24 GB — not feasible and not in scope).

### 4.3 DeFi tracker — Market / DeFi section

A DeFi section is added to the Market page, below the example envelope and the validate form. It presents the DeFi tracker skill (skills/defi-tracker/SKILL.md) in readable form. It is observation only (TOOL-MKT-01, SENTIMENT_ONLY). It does not trade, does not hold a key, and does not place an order.

Content (from the skill §9 and §9.8 — the skill file is the authority; the PWA renders it, it does not rewrite it):

- **Chainlink oracle eye (Libertas OODA).** Chainlink supplies the market data the tracker observes in the OODA Observe step.
  - Price source: Data Feeds (push, onchain) for lending/collateral valuation; Data Streams (pull, sub-second) for high-frequency and prediction-market resolution.
  - Chainlink 24/7: continuous pricing for equities, commodities, and other real-world assets — weekday session data (pre-market, regular, post-market, overnight) plus an off-hours reference from multiple perpetual-futures venues (8:00pm ET Friday to 8:00pm ET Sunday and holidays), with stale-data filtering, outlier limits, and session-aware stitching. Data partners: FTSE Russell, ICE, S&P Global Ratings, Tradeweb, Deutsche Börse, SIX, SGX FX. Launch adopter: Aave (Horizon, starting with high-volume US equities).
  - Prediction-market resolution: the Polymarket pattern — resolve short-duration markets on Chainlink Data Streams (XAU/USD, XAG/USD for gold/silver) with a time-weighted average price (TWAP) reference and CRE orchestration. The tracker observes resolution feeds; it does not resolve markets and does not place bets.
  - Proof of Reserve (PoR): a backing attestation input for tokenized assets and stablecoins, verified against the PoR feed. A price feed is not proof of backing and a PoR attestation is not a price. NOT STATED (do not set from the video): PoR heartbeat, attestation cadence, reserve-audit frequency, and per-asset PoR parameters — source from Chainlink's Proof of Reserve documentation.
  - CCIP 2.0: the cross-chain layer (the only interoperability solution stated to meet ISO 27001 and SOC 2 Type 2). DTCC uses it as its interoperability layer (Ethereum and Solana). NOT STATED: per-chain lane list, per-lane fees, transfer limits.
  - ACE (Automated Compliance Engine): the compliance layer. NOT STATED: no ACE rule or parameter values were stated.
  - CRE (Chainlink Runtime Environment): orchestrates transaction lifecycles and the golden record. The tracker observes CRE-orchestrated flows; it does not orchestrate them.
  - Provenance of every oracle data point (feed, session, timestamp, source) in the envelope's provenance triad. NOT STATED: per-feed heartbeat intervals and deviation thresholds — source from Chainlink's Data Feed documentation.
- **Chainlink + DTCC — institutional collateral and the attestation model.** (Skill §9.8. Note: §9.8 is live in the repo at commit 15483396 (25,172 bytes, SHA b4be4806…), pushed 2026-12-01 ~12:14 CST and verified byte-identical. The PWA includes §9.8 content as live repo content.)
  - DTCC Tokenization Service (DTS): launched Oct 28, 2026 (SEC no-action letter Dec 2025; 30+ firms in live production trades July 2026). Same-CUSIP, same-entitlement digital twins of DTC-held assets — select Russell 1000 constituent stocks, major-index ETFs, and US Treasuries (34 tokenized securities). The token IS the asset, not a receipt. The same-CUSIP twin is the TradFi-side attestation (the equivalent of a PoR attestation on the DeFi side).
  - Collateral AppChain: DTCC's shared blockchain infrastructure for near-real-time movement, valuation, and settlement of tokenized collateral, built on Chainlink's data standard and CRE. Timeline: Q4 2026 production target AND H1 2027 go-live — two attributed dates; present both, do not present a single date.
  - Fulcrum: CRE + CCIP + Data Streams; mirror-asset + financing request contract. Worked example: a cash-lending transaction with tokenized Microsoft stock as collateral. BlackRock's BUIDL (launched March 2024, ~8 blockchains expanding toward 12, > $2.5B AUM; $100M 24/7 atomic-swap liquidity facility, $50M seed) is the live collateral-leg example.
  - CCIP 2.0 as DTCC's interoperability layer (Ethereum and Solana; DTCC chose interoperability over its own L1).
  - The two oracle functions for collateral: (1) real-time valuation and (2) eligibility on-chain.
  - Collateral and repo economics (the observed signal): DTCC holds ~$115T and settles $20T/day; $30T is placed on-chain; $114T in corporate assets is the untapped collateral source; tokenized repo can save 20–30% of balance-sheet capacity. The tracker observes collateral mobility (movement, valuation, eligibility, repo) — not token issuance. ("Selling collateral mobility rather than the token.")
  - Open problem — gross-vs-net settlement: blockchain settles gross; DTCC settles net (it nets down 98% of the trades it sees). This is an open problem, not a solved one. The tracker treats settlement as a risk dimension.
  - NOT STATED: per-feed heartbeat/deviation thresholds, PoR numeric parameters, CCIP lane/fees, and ACE rule values.
- **Polymarket data source (corrected).** The Polymarket read path for the tracker is the official unified Python SDK (Polymarket/py-sdk, `pip install polymarket-client`), read-only via PublicClient. Do NOT use Polymarket/py-clob-client — it is archived and its README states it is "no longer functional and should not be used for new or existing integrations." The exact public-data methods the tracker needs (order book / midpoint / price) in py-sdk are not yet verified from the SDK source; the PWA must not list method names that have not been verified. Polymarket/agents (autonomous trading) is off-limits. The tracker observes; it does not trade.
- **Governance fit (shown on the page):** oracle data is a market signal (SENTIMENT_ONLY) unless it is a verified attestation (PoR / DTCC same-CUSIP entitlement). A 24/7 reference price is a pricing input for risk management; the DTCC digital twin carries legal entitlements. The two are different kinds of evidence and must not be conflated. All oracle parameters are SOURCE_REPORTED from Link:NYC (Oct 29, 2026) and the Asset Manager's Playbook panel. Nothing is VERIFIED_FACT until the Human Supervisor signs off at Gate E3.

Mobile: the DeFi section is a set of collapsible subsections (Chainlink oracle eye; Chainlink + DTCC; Polymarket source; Governance fit), each collapsed by default except the first. Each subsection is a single-column card. Long numbers and dates are shown in a readable list, not a wide table.

### 4.4 Dashboard snapshot content as reference

The dashboard snapshot artifact (slug museintelligence-dashboard-snapshot) is the reference for what each page shows. Gemini must use the snapshot's page content (the 8 pages as captured 2026-12-01) as the source of truth for the PWA's page content, not invent page content. Where the snapshot and this spec differ, this spec governs the mobile layout and the snapshot governs the content.

### 4.5 All markdowns — the full library (highest-priority content requirement)

The mobile app must include and render EVERY markdown document from BOTH GitHub repositories. No markdown is left out. This is the highest-priority content requirement in this spec — above the 8 pages, above the DeFi section, above every other content item. The inventory is museintelligence-markdown-inventory.md (fresh clones 2026-12-01: app @ 4876c021, library @ e274753).

**Counts (measured, not estimated):**
- App repo (museintelligence-app): 21 markdown files, 14,235,948 bytes. Without the verbatim blog archive (docs/wordpress-posts.md, 13,689,381 bytes), the other 20 files total 541,037 bytes.
- Library repo (museintelligence-library): 584 markdown files, 13,599,258 bytes — 580 blog posts totalling 13,549,126 bytes, plus 4 non-post documents (AGENTS.md, README.md, MODEL_CONTEXT_PROTOCOL.md, COLLABORATION.md) totalling 50,132 bytes.
- Combined: 605 markdown files, 27,835,206 bytes (about 26.5 MiB).
- The library index.json at the same commit has 580 entries (title, date, url, source_id SRC-WP-<id>, source_locator, path, retrieval_timestamp 2026-11-27T16:42:05Z).

**README.md and AGENTS.md are the highest-priority documents in the Library.** README.md (app repo root, 10,172 bytes, 215 lines) is the entry point / overview; AGENTS.md (app repo root, 207,745 bytes, 838 lines) is the constitution (Tier 2 governance). Both are pinned at the top of the Library in a "Start here" section (§2.10), so they are the first documents a user sees. README.md renders in full as the app's home/overview document. AGENTS.md is a very large document and must NOT be rendered as a single unbroken scroll: it renders with a table of contents / section jump list, collapsible sections, in-document search, and its §15 source index (580 rows, lines 220–806) made searchable and paginated rather than one giant scroll. Both carry their source/provenance line (repo, path, commit) like every other document, and both stay SOURCE_REPORTED until Human Supervisor sign-off at E3.

**Core documents (named so the build is concrete — all required, none ranked above the others except README.md and AGENTS.md):** the ICD203 spec and rendering (data/renderings/museintelligence-icd203-gemini-spec.md, data/renderings/museintelligence-icd203-gemini.md), agents.md (five-agent runtime spec), the AEQUITAS arXiv paper (docs/aequitas-rulechain-interdiction-gate-arxiv-paper.md), the crypto policy tracker paper (docs/crypto-policy-tracker-arxiv-paper.md), the LangChain Deep Agents document (docs/langchain_deep_agents_subagents.md), the DeFi tracker skill (skills/defi-tracker/SKILL.md), the Neo4j and blog-ontology documents (docs/neo4j-migration.md, docs/blog-ontology.md, docs/neo4j-agents-md-section17.md), the governance documents (governance/PC-001-amendment.md, governance/policy_conflict_register.md), the wiki index (wiki/index.md), the roadmap (ROADMAP.md), and the 580 blog posts in the library repo.

**How the app surfaces them (the architecture Gemini must follow):**
- A "Library" (or "Read") section (§2.10) lists ALL markdowns, grouped by source — App repo (specs, docs, papers, governance, skills) and Library repo (the 580 blog posts by year/month) — with the per-repo counts shown (app repo 21, library repo 584; combined 605).
- Each markdown renders as readable mobile HTML (headings, lists, tables stacked, code blocks scrollable inside the block, links preserved). The app renders the markdown content itself, not just a link out to the repo. A link out to the repo may be shown as a secondary "View source" link; it is never the only way to read a document.
- Search: a search box that searches titles across all 605 documents and, where feasible, full text — using the library index.json (580 entries) as the browse/search index for the blog posts, and the app-repo document list (path + title) for the app repo.
- Source and provenance on every document: each document page shows its repo, its path, and (where known) its commit / verification status. All content stays SOURCE_REPORTED until Human Supervisor sign-off at E3. No document is presented as VERIFIED_FACT.
- The DeFi tracker skill (skills/defi-tracker/SKILL.md) must be readable in the Library as a document, in addition to the Market-page DeFi section (§4.3). Its §9.8 Chainlink + DTCC content is live in the repo @ 15483396.
- The 8 pages remain, and the Documents (§2.2) and Renderings (§2.3) pages link into the full Library — they are not the whole library (Documents shows the 2 registered ingest sources; Renderings shows the 2 built renderings).
- The verbatim blog archive (docs/wordpress-posts.md, 13,689,381 bytes) is listed in the Library but is NOT rendered as one giant page; the readable units are the 580 individual post files in the library repo.

**Offline and bundle size (honest approach):**
- The app caches the markdown index and the documents the user opens (service worker, cache-on-open — §3.2), with a clear offline banner and cached timestamps. Do NOT claim all 13.5 MB of blog posts (or all 27.8 MB of markdown) are bundled in the initial install. The honest approach: the index ships in the app, each document is fetched on demand from the public repos via their raw-file endpoint and cached on open.
- If Gemini proposes bundling everything, it must show the total size first (27,835,206 bytes, about 26.5 MiB) and get the size into the build report. The initial bundle size vs. the on-demand size must both be stated in the build report.
- The library snapshot is 4 published posts behind the blog (posts 18325, 18327, 18333, 18342 are published on the blog but not in the library snapshot; post 18272 is still unpublished). The Library shows the snapshot as it is; it does not claim to include posts that are not in the repos. A re-scrape is deferred, not to be chased.

## 5. Governance and safety for the mobile build

The same governance applies to the PWA as to the web app. Nothing in the mobile build weakens it.

- **18 gates apply.** The PWA build itself is gated by the 18-gate acceptance checklist (A×4, B×4, C×4, D×3, E×3). D2 and E3 are MANUAL by design (Human Supervisor). The PWA must pass the linter (tools/aequitas_gate_linter.py) with no new failures. The spec itself must not introduce a floating GitHub/Hugging Face reference, a causal predicate as a relationship, or generated content presented as source evidence (every generated passage is labelled GENERATED_ANALYSIS).
- **PC-001 fail-closed.** Prohibited causal predicates (CONTROLS, OWNS, FINANCES, EXECUTES_C2) are rejected and quarantined, never downgraded to RELATED_TO. The PWA must not render a causal relationship as a graph edge. If a causal claim is attempted (in content or in a form input), reject it and quarantine the assertion.
- **SENTIMENT_ONLY.** Market data in the PWA is a crowd-sentiment snapshot, never event evidence (trigger: MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE). No envelope, price, or oracle data point in the PWA is cited as proof that an event happened or will happen.
- **No trading, no autonomous publish, no background execution.** The PWA does not trade, does not place orders, does not hold a private key, does not push to GitHub, does not publish to WordPress, and does not run a Neo4j migration. The service worker does not execute in the background beyond caching/serving. There is no background sync and no push.
- **No new write/mutation endpoint.** The PWA must not add any new write or mutation endpoint. The two existing GET endpoints that write/run on the server (/renderings?build=1 and /gates?run=1) are a known open design question; in the PWA they are shown inert with a note (see §2.1, §2.6). The Market validate form and the GitHub pin-and-fetch form are existing read-only/validation functions and are kept as-is.
- **Service worker must not serve stale gate results as current.** See §3.2. A cached gate result is always labelled with its timestamp and an offline banner.
- **All claims SOURCE_REPORTED until E3.** Every claim in the PWA is SOURCE_REPORTED until the Human Supervisor signs off at Gate E3. Nothing in the PWA assigns VERIFIED_FACT. The Dashboard footer ("All claims are SOURCE_REPORTED until a human reviews the source. Nothing here assigns VERIFIED_FACT.") is shown on every page footer.
- **Six-tier precedence.** Human-Approved Policy > AGENTS.md > AEQUITAS Gate > Task Contract > CHAIN.md Dispatch > Model Preference. The PWA build follows the same precedence. The model (Gemini) is a reasoning engine only (Tier 6); boundaries are enforced deterministically outside the model.
- **Six interdiction triggers.** INCOMPLETE_PROVENANCE; SIMILARITY_IS_NOT_CORROBORATION; MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE; GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE; PROHIBITED_CAUSAL_RELATIONSHIP; SILENT_EPISTEMIC_UPGRADE. Any trigger firing halts the affected output; the output is quarantined and is not shown as fact.
- **Free, no account, no paywall.** The PWA is free to use. No account is required to view the dashboard, no subscription, no paywall, no in-app purchase. No login wall before the Dashboard. (A future account, if ever added, is out of scope for this spec.)

## 6. Acceptance checklist for the PWA build

Gemini must verify each item and report the result before the build is called done. The Human Supervisor signs off at Gate E3.

- [ ] **Manifest valid and served.** manifest.json is served from the app root with the fields in §3.1, valid JSON, correct content-type, and the name/short_name/icons/start_url/display/theme_color as specified.
- [ ] **Service worker registers and caches the shell.** sw.js registers from the app root, installs, and caches the app shell (8 page shells, stylesheet, manifest, icons). The shell loads offline. The old cache is deleted when the version changes.
- [ ] **Install prompt appears on Android Chrome.** On Android Chrome, the install prompt (beforeinstallprompt) fires and the PWA's own "Install MuseIntelligence" button is shown. The app installs to the home screen and launches standalone (no browser chrome).
- [ ] **Add to Home Screen works on iPhone Safari.** On iPhone Safari 16.4+, the PWA installs via Share > Add to Home Screen, launches standalone, and shows the iOS install hint card on first visit. No fake install button is shown on iOS.
- [ ] **All 8 pages render at 390px with no horizontal overflow.** Dashboard, Documents, Renderings, Provenance, Quarantine, Gates, Market, GitHub — each renders single-column at 390px (and at 360px) with no horizontal page scroll and no cut-off content. Tables are stacked into cards; the 18-gate table is stacked into per-gate cards.
- [ ] **Offline fallback shows.** With the network off and no cached copy of the requested page, the offline fallback page shows (app title, offline message, links to cached pages). With the network off and a cached copy, the cached page shows with its cached timestamp and the offline banner.
- [ ] **Gates page shows the correct 11/6/1 result with the archive-file note.** The Gates page shows "11 passed, 6 failed, 1 manual — 18 gates total (exit 1)", the per-gate table/cards, and the note that the 6 failures are in docs/wordpress-posts.md (the verbatim blog archive), with the repo-linter 17/0/1 (D2) comparison. D2 is MANUAL. E3 passes on the signed record.
- [ ] **The DeFi/Chainlink section is present.** The Market page has the DeFi section (§4.3) with the Chainlink oracle eye, the Chainlink + DTCC subsection (including the dual AppChain timeline and the gross-vs-net open problem), the corrected Polymarket source (py-sdk, not the archived py-clob-client), and the governance-fit note. The §9.8 content is live in the repo @ 15483396.
- [ ] **Every markdown is listed (count matches the inventory).** The Library lists all 605 markdowns — app repo 21, library repo 584 — with the per-repo counts shown. The count in the app matches museintelligence-markdown-inventory.md exactly. No markdown is missing.
- [ ] **README.md and AGENTS.md are pinned first.** The Library opens with a "Start here" section: README.md (rendered in full) then AGENTS.md. AGENTS.md renders with a table of contents / section jump list, collapsible sections, in-document search, and a searchable/paginated §15 index — never a single unbroken 207 KB scroll.
- [ ] **Every markdown renders on mobile at 390px with no horizontal overflow.** Spot-check at minimum: README.md, AGENTS.md, one paper (AEQUITAS or crypto policy tracker), one blog post, the DeFi tracker skill, and the wiki index. Headings, lists, and tables stack; code blocks scroll inside the block; no page-wide horizontal scroll.
- [ ] **Search finds a known title from each repo.** Searching the Library finds a known app-repo document (e.g. "MuseIntelligence ICD203") and a known blog-post title from the library. The search box searches titles across all 605 documents.
- [ ] **The source/provenance line appears on each document.** Every document page shows repo, path, and (where known) commit, with the SOURCE_REPORTED tag. No document is presented as VERIFIED_FACT. The DeFi skill document shows its §9.8 content as live in the repo @ 15483396.
- [ ] **The offline cache works for an opened document.** Open a document, go offline, reopen it — it reads with its cached timestamp and the offline banner. The Library index browses offline. The initial install does NOT bundle all 27,835,206 bytes of markdown; the build report states the initial bundle size and the on-demand size.
- [ ] **Model status is honest.** The Dashboard Decide card reads "Unavailable — model commit SHA is not pinned" with the full pin explanation. No chat/generate box is present. No model weights are loaded.
- [ ] **No console errors.** The PWA loads with no console errors on Android Chrome and iPhone Safari. The service worker registration logs success. A failed service-worker registration degrades gracefully to a normal website (no broken install prompt).
- [ ] **The app is free with no paywall.** No account, no subscription, no paywall, no in-app purchase, no login wall before the Dashboard. The app is free to use.
- [ ] **Linter clean.** The PWA build files (manifest, service worker, pages) pass the repo linter (tools/aequitas_gate_linter.py) with no new failures, and the spec itself introduces no floating GitHub/Hugging Face reference, no causal predicate as a relationship, and no generated content presented as source evidence (every generated passage is labelled GENERATED_ANALYSIS).

## 7. Sources

| source_id | source_locator | retrieval_timestamp | human-reviewed |
| --- | --- | --- | --- |
| SRC-APP-AGENTS-2026-11-25 | AGENTS.md @ 01d10f8 (Tier 2 constitution) | 2026-11-25T00:00:00Z | no |
| SRC-APP-SPEC-2026-11-25 | data/renderings/museintelligence-icd203-gemini-spec.md @ 01d10f8 | 2026-11-25T00:00:00Z | no |
| SRC-APP-REPO-2026-12-01 | museintelligence-app (GitHub, jessrsd2025-svg), main @ 468e247 | 2026-12-01T00:00:00Z | no |
| SRC-AISTUDIO-APP-2026-11-27 | MuseIntelligence ICD203 (Google AI Studio app) — aistudio.google.com/apps/8fe43f83-39a1-4408-9d45-a23426fdf37d | 2026-11-27T00:00:00Z | no |
| SRC-DASH-SNAPSHOT-2026-12-01 | MuseIntelligence Dashboard Snapshot (web artifact, slug museintelligence-dashboard-snapshot) and the fetched live pages in the workspace dash-snapshot folder | 2026-12-01T00:00:00Z | no |
| SRC-DEFI-SKILL-2026-12-01 | skills/defi-tracker/SKILL.md (DeFi tracker skill; §9 Chainlink oracle eye live @ 4876c021; §9.8 Chainlink + DTCC live @ 15483396) | 2026-12-01T00:00:00Z | no |
| SRC-CHAINLINK-LINKNYC-2026-10-29 | Chainlink Link:NYC Live (Oct 29, 2026) — video youtube.com/live/5WLMVKkv2Ss; full summary in the workspace notes | 2026-10-29T00:00:00Z | no |
| SRC-CHAINLINK-ASSET-MANAGERS-PLAYBOOK-2026-10-29 | Chainlink Link:NYC — "The Asset Manager's Playbook" (BlackRock, Fidelity, Morgan Stanley), video youtu.be/ja7A34DugQQ; full analysis in the workspace notes | 2026-10-29T00:00:00Z | no |
| SRC-CHAINLINK-DTCC-COLLATERAL-2026-10-29 | Chainlink Link:NYC — "From Market Hours to Market Infrastructure: Enabling 24/7 Collateral Mobility" (DTCC, ICE, FTSE Russell, Cboe, Chainlink), video youtube.com/watch?v=XUwTMsOqs9Y | 2026-10-29T00:00:00Z | no |
| SRC-DTCC-CONNECTIVE-TISSUE-2026-09 | DTCC — "The Connective Tissue of Digital Finance" (white paper, September 2026) | 2026-09-01T00:00:00Z | no |
| SRC-POLYMARKET-PYSDK-2026-12-01 | Polymarket/py-sdk (official unified Python SDK; PublicClient read-only; replaces the archived py-clob-client) | 2026-12-01T00:00:00Z | no |
| SRC-MD-INVENTORY-2026-12-01 | museintelligence-markdown-inventory.md — full markdown inventory of both repos (605 files, 27,835,206 bytes; app @ 4876c021, library @ e274753; fresh clones 2026-12-01) | 2026-12-01T00:00:00Z | no |
| SRC-SPEC-SELF-2026-12-01 | museintelligence-mobile-pwa-spec.md (this spec) | 2026-12-01T00:00:00Z | no |

Epistemic tag for this spec: SOURCE_REPORTED / GENERATED_ANALYSIS. Nothing in this spec is a verified fact until the Human Supervisor signs off at Gate E3.

---

## Notes for Gemini (read before building)

- Build mobile-first at 390px. Test at 390px, 360px, and 768px. No horizontal overflow.
- Keep the web app's styling (navy #1a1a2e, cream #fdfdf8, link blue #9ecbff). Do not redesign the palette.
- Use the dashboard snapshot page content verbatim as the content source. Do not invent page content.
- Do not add a chat box, a model runner, a trade button, a publish button, or a login wall.
- The two GET endpoints that write/run on the server (/renderings?build=1, /gates?run=1) are shown inert with a note. Do not add a new run/build endpoint.
- The §9.8 Chainlink + DTCC content is live in the repo @ 15483396. Include it in the PWA as live repo content.
- The Polymarket read path is py-sdk (PublicClient), not the archived py-clob-client. Do not use py-clob-client.
- The Library must include ALL 605 markdowns from both repos — nothing is left out. README.md and AGENTS.md (app repo root) are pinned at the top in a "Start here" section. AGENTS.md (207,745 bytes, 838 lines) must render with a table of contents, collapsible sections, in-document search, and a searchable/paginated §15 index — never one unbroken scroll.
- Do not bundle all 27.8 MB of markdown in the initial install. Ship the index, fetch documents on demand, cache on open. State the initial bundle size and the on-demand size in the build report.
- Render markdown content in the app. Do not link out to the repo as the only way to read a document.
- The Qwen model is Unavailable (pin unapplied). Show that honestly. Do not load weights on the phone.
- If a requirement in this spec conflicts with a PWA platform limit (especially on iOS), follow the platform limit and note the difference in the build report — do not claim a capability that does not exist.
