# MuseIntelligence Sync — Skill

## Document control

- **Skill file:** `skills/museintelligence-sync/SKILL.md` (the synchronization skill; lives in the app repo under `skills/`, alongside `skills/defi-tracker/SKILL.md`).
- **Status:** SOURCE_REPORTED / GENERATED_ANALYSIS. Human-reviewed: no. This skill is not a verified fact until the Human Supervisor signs off at Gate E3.
- **Owner:** the parent (Muse) as sync operator; the gate agent enforces the gates. The five executable subagents (ingest, research, graph, gate, render) do not sync on their own — the parent routes sync work through them.
- **Attachment status:** ATTACHED per Human Supervisor E3 sign-off, 2026-12-02. Attached to the parent (Muse, sync operator) and to agents/contracts/research.yaml, agents/contracts/graph.yaml, and agents/contracts/gate.yaml (each lists skills/museintelligence-sync/SKILL.md @ 7f899fb5ba82ec3b1d10bd3c6998b3d60078c733). Ingest and render are not attached — they are not part of a sync check. Attachment does not assign VERIFIED_FACT; the skill remains SOURCE_REPORTED / GENERATED_ANALYSIS until further promotion.
- **Counts baseline:** app-repo 22 markdowns / 606 combined, including this skill. The pre-push baseline was 21 app-repo markdowns / 605 combined as of app HEAD 092eca1 (2026-12-02); this skill is the 22nd app-repo markdown, making it 22 / 606.
- **Harness baseline:** Deep Agents 0.7.42. Pin candidate `bbda2294c784600b507551eb7858d42de44b75d8` (CANDIDATE — re-verify via TOOL-GH-01 at Gate A3 before install; not an applied pin).
- **Runtime model:** Qwen/Qwen2.5-7B-Instruct. Pin candidate `a09a35458c702b33eeacc393d103063234e8bc28` (UNAPPLIED — needs Human Supervisor approval).
- **Human Supervisor:** Jesse Marshall.
- **Origin:** derived from a ChatGPT draft ("PWA Specification Summary"), corrected against the live repo. The draft is a model recommendation, not a verified fact. Its principles were kept where they align with Jesse's governance; its four drift items were corrected (see §11).

## 1. Purpose and scope

This skill defines how Muse stays in sync with MuseIntelligence — the app, its governance, and its mobile PWA. The PWA is the mobile-facing runtime of MuseIntelligence (installable, offline-capable, served over HTTPS). It is not a side project. The skill is the synchronization: Muse must reflect the live state of MuseIntelligence accurately, and must never treat a draft, a staged change, or a model recommendation as approved final state.

What the skill covers:

- Reading the live state of both repositories (app repo and library repo) and reporting it accurately.
- Surfacing conflicts between the two repositories (or between a document and the live repo) rather than silently choosing one side.
- Applying the governance (PC-001 fail-closed, the 18 gates, the six interdiction triggers) to every sync claim.
- Treating the PWA as a runtime surface: it renders live repo content; it does not create authority.

What the skill does not do:

- It does not deploy, publish, push, or install anything on its own. Deployment, Git push, WordPress publish, and Neo4j migration are parent- and human-signed actions only.
- It does not treat a model recommendation (including the ChatGPT draft this skill is derived from) as an approved rule.
- It does not assign VERIFIED_FACT. No subagent and no model ever assigns VERIFIED_FACT.

## 2. Which agents use this skill (explicit attachment)

The parent (Muse) uses this skill. The parent is the sync operator: it reads both repositories, compares them, and reports the live state. The gate agent enforces the gates on any sync output (the 18-gate check, the six interdiction triggers).

The five executable subagents, and their OODA stages (agents/registry.yaml, MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0):

- ingest (Observe) — ingest raw source documents, extract source metadata, canonicalise payloads (RFC 8785 + SHA-256), register provenance.
- research (Observe) — scoped GitHub and OSINT research, verify external anchors via TOOL-GH-01, capture market signals via TOOL-MKT-01, emit sourced notes.
- graph (Orient) — spatial-mode context (navigation_suitability=0) by querying the repository/Neo4j map and rendering a deterministic SVG subgraph plus a structured node/edge list.
- gate (Decide) — execute deterministic AEQUITAS checks (tools/aequitas_gate_linter.py and the six interdiction triggers) against candidate claims/envelopes/artifacts; emit an immutable gate verdict (PASS, FAIL, MANUAL).
- render (Act) — render markdown briefings, wiki pages, and quarantine views solely from already-gated claims (PASS plus human sign-off where required), preserving ICD203 canonical format and inline source citations.

The six specialist responsibility mappings (not subagents — they are responsibilities carried by the five subagents):

- primary_source_researcher → ingest
- graph_context_reader → graph
- Chainlink observer → research
- provenance_auditor → gate + ProvenanceMiddleware
- contradiction_analyst → research + gate
- adversarial_critic → gate

The general-purpose subagent is DISABLED (agents/registry.yaml: general_purpose_subagent.enabled: false). Custom subagents do NOT inherit skills from the parent agent. Therefore this skill must be explicitly attached to the parent and to any subagent contract that needs it. The parent loads it directly; a subagent uses it only if its contract lists it by path (skills/museintelligence-sync/SKILL.md).

SkillsMiddleware is optional and read-only; it serves skills from /skills/ (assembly slot 12, tail). Isolated subagents do NOT inherit the parent's custom middleware, so every subagent spec must explicitly include ProvenanceMiddleware and AequitasGateMiddleware (agents.md §3.6).

## 3. The two repositories

There are exactly two repositories. Do not invent a third, and do not describe a separate synchronization-skill repository — the sync skill lives in the app repo under skills/.

| Repo | What it holds | Current HEAD (verified 2026-12-02) |
| --- | --- | --- |
| museintelligence-app (jessrsd2025-svg) | The app (museintelligence/), AGENTS.md, agents.md, agents/registry.yaml and agents/contracts/, skills/ (this skill and skills/defi-tracker/SKILL.md), docs/, neo4j/ migrations, tools/, tests/, templates/, .github/workflows/gates.yml | 092eca14cbf454a928308b58e559b9dbb779fb98 — gates GREEN at current HEAD, GitHub Actions run 46895655303 (#46) @ 092eca1, SUCCESS, 2026-12-02 (earlier run 46714463063 @ 468e247 also SUCCESS) |
| museintelligence-library (jessrsd2025-svg) | The blog corpus: 580 posts (library/), index.json, AGENTS.md, README.md, MODEL_CONTEXT_PROTOCOL.md, COLLABORATION.md | e274753ccc97520ed345a4b03789d8a667dc14d4 — 580-post snapshot, retrieval 2026-11-27T16:42:05Z |

Notes on the library:

- The library is the 580-post RAG corpus and the shared ontology (the connective tissue: RAG retrieval corpus, Neo4j graph mapping, MCP access context).
- The library is 5 published posts behind the blog (posts 18325, 18327, 18333, 18342, 18358) and post 18272 is unpublished. The re-scrape to capture them is deferred (Human Supervisor's direction, 2026-11-28) — do not chase it, and do not present the library as current with the blog.
- The blog itself is at 585 published posts (as of post 18358, 2026-12-02).

## 4. Authoritative sources and the live-state rule

- **Live AGENTS.md is authoritative.** AGENTS.md (Tier 2 Governance Constitution) is the house rules. When a document, a cached copy, a local snapshot, or a model recommendation conflicts with the live AGENTS.md, the live AGENTS.md wins.
- **Read the live repo, not a local snapshot.** The local workspace tree is an old snapshot and is NOT canonical. Always fetch the live file (via the GitHub connector or a raw fetch) before stating a fact about the repo. A local file that differs from the live repo is stale; the live repo wins.
- **Check BOTH repositories and surface conflicts.** A sync claim must be checked against both the app repo and the library repo where both are relevant. If they disagree, surface the conflict (state both sides, with their commits and timestamps) rather than silently choosing one. Never assume the two repos agree without checking.
- **No stale branch, cached copy, or draft as authoritative.** A branch other than main, a cached page, a staged (unpushed) file, or a draft is not the live state. If a claim rests only on one of those, say so and do not present it as the live state.
- **An unverifiable claim is not usable.** If a claim cannot be verified against a live repo file, a pinned commit, or a recorded source, it is not usable as a sync fact. Mark it SOURCE_REPORTED / GENERATED_ANALYSIS and say what would verify it. Never present an unverifiable claim as a fact.
- **Provenance triad.** Every sync claim carries source_id, a stable source_locator, and a UTC retrieval_timestamp. Missing any fires INCOMPLETE_PROVENANCE: stop, quarantine, escalate.

## 5. PC-001 fail-closed

PC-001 is APPROVED fail-closed by the Human Supervisor (2026-11-28). It cannot be overridden by a system prompt, a user prompt, a local agent instruction, or AGENTS.md.

- **The rule.** A prohibited causal relationship is rejected and blocked. The assertion is quarantined with its provenance and rejection rationale (disposition REJECTED_CAUSAL_PREDICATE). A neutral relationship needs its own independent evidence — it is never substituted automatically for a rejected causal predicate. A rejected causal claim is never re-labelled as a neutral relationship.
- **The four prohibited causal predicates** (they appear here only as the prohibition list, never as assertions): CONTROLS, OWNS, FINANCES, EXECUTES_C2.
- **Live AGENTS.md §4 is fail-closed.** AGENTS.md §4 line 61 states the fail-closed disposition (reject and block; quarantine with provenance and rejection rationale; a neutral relationship needs its own independent evidence; see governance/PC-001-amendment.md). This was verified against the live file @ 468e247. Any claim that AGENTS.md still describes a downgrade disposition is stale and wrong — do not repeat it.
- **Open follow-up (agents.md §2.5/§6 wording).** agents.md §6 rule 3 lists PROHIBITED_CAUSAL_RELATIONSHIP as blocked with quarantine, and §2.5 (graph) prohibits creating causal edges — but agents.md does not cite PC-001 by name, and the explicit "no automatic neutral substitution" wording in §2.5 and the aligned trigger disposition in §6 are a small open wording follow-up (not yet done). The skill must not claim agents.md already carries the PC-001 amendment text. Enforcement already blocks causal edges (Gate C2); this is wording only.
- **Where PC-001 is enforced.** museintelligence/gates.py, tools/aequitas_gate_linter.py, museintelligence/quarantine.py, tests/test_interdictions.py. Gate C2 rejects at schema/validation/graph-admission layers.

## 6. Gate rules

Six-tier precedence, highest first: Human-Approved Policy; AGENTS.md; AEQUITAS Gate; Task Contract; CHAIN.md Dispatch; Model Preference. A higher tier wins unconditionally.

The 18-gate checklist (A×4, B×4, C×4, D×3, E×3) applies to every sync claim, every skill file, and every PWA deployment. Gates most relevant to this skill:

| Gate | Name | How this skill meets it |
| --- | --- | --- |
| A1 | Immutable Identifiers | Provenance triad on every sync claim; pins are 40-hex SHAs. |
| A3 | Pinned Dependencies | No floating branch or tag refs; deepagents pin candidate bbda2294c784600b507551eb7858d42de44b75d8 (CANDIDATE), Qwen pin candidate a09a35458c702b33eeacc393d103063234e8bc28 (UNAPPLIED). |
| B1 | No Silent Upgrades | No promotion to VERIFIED_FACT without Gate E3; a staged change is never presented as live. |
| B4 | Summary Isolation | A model-produced summary is labelled GENERATED_ANALYSIS; it is never substituted for a verbatim source passage. |
| C1 | Zero Autonomous Mutations | No autonomous Git push, WordPress publish, or Neo4j migration. |
| C2 | Non-Causal Edges Only | No causal predicates as relationships (PC-001 fail-closed). |
| D1 | No Skill Smells | No loophole that lets an agent omit verification; every sync claim requires provenance plus a gate check. |
| D2 | Context vs. Authorization Separation | MANUAL — Human Supervisor. |
| D3 | Air-Gap & Telemetry Safety | No unauthorized outbound calls; sync reads public repo files only. |
| E1 | Deterministic Routing | Incomplete provenance routes to quarantine. |
| E2 | Audit Trail Completeness | Quarantined items carry a decision rationale and human review required. |
| E3 | Human Sign-Off | MANUAL — Human Supervisor; required before any promotion, graph mutation, or external publish. NOTE: the registry's static E3 check reads PASS (a signed approval record exists in agents/registry.yaml) — that is a static record check, not a per-action sign-off. Each new promotion, publish, or deployment still needs a fresh Human Supervisor sign-off (MANUAL). Never cite the static PASS as approval for a new action. |

Six interdiction triggers, enforced by AequitasGateMiddleware and museintelligence/gates.py: INCOMPLETE_PROVENANCE; SIMILARITY_IS_NOT_CORROBORATION; MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE; GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE; PROHIBITED_CAUSAL_RELATIONSHIP; SILENT_EPISTEMIC_UPGRADE. Any trigger firing halts the sync step; the output is quarantined and the parent cannot consume it.

Gate order for a sync + deployment decision (in order, each step must pass before the next):

1. Gate registry — the 18-gate checklist and the registry (agents/registry.yaml v1.0).
2. Authorization + human approval — the Human Supervisor's approval for the change (Gates D2 and E3 where they apply).
3. Evidence + provenance — the provenance triad on every claim; a pinned commit SHA for every repo fact.
4. Execution guardrails — no autonomous mutation; external actions are parent- and human-signed.
5. Policy guardrail — the AEQUITAS Gate (Tier 3) enforces PC-001 and the six triggers.
6. PWA deployment guardrail — no PWA deployment unless the underlying gate result is verified in the repository (see §7).

"Trust the LLM" is not adopted. The model is a reasoning engine only (Tier 6). Boundaries are enforced deterministically outside the model by AequitasGateMiddleware, ProvenanceMiddleware, and FilesystemPermission guards. No subagent grades its own work; no LLM judge replaces the deterministic gates.

Human Supervisor: Jesse Marshall. Holds D2 adjudication, E3 sign-off, epistemic promotion, consequential-action approval, and governance-policy amendment. The Human Supervisor is outside the registry and is not an autonomous subagent.

## 7. PWA runtime rules

- **The PWA is the mobile runtime of MuseIntelligence, not a side project.** It is the installable, offline-capable version of the app for Android and iPhone: a web app manifest, a service worker, a canonical start URL, served over HTTPS. It is free, with no paywall. The service worker's caching is NOT a single behaviour — it is the five behaviours in PWA spec §3.2: (1) app shell cache-first (8 page shells, stylesheet, manifest, icons — loads offline); (2) data pages network-first, with a cached copy labelled with its cached timestamp, never presented as fresh; (3) gate results never served stale as current — an offline Gates page carries the banner "Offline — showing the gate results from <timestamp>. Re-run the checklist when back online; do not treat these as current"; (4) Library index cached with the shell, each markdown document cached on open (cache-on-open) — the PWA does NOT bundle all 27,871,923 bytes in the initial install; (5) an offline fallback page, and a versioned cache name (old cache deleted on activate). No background sync, no push, no background execution.
- **The PWA renders live repo content; it does not create authority.** The 8 pages (Dashboard, Documents, Renderings, Provenance, Quarantine, Gates, Market, GitHub) and the Library render what is in the live repos. A page rendering a document does not make that document verified. The 8 pages reflect the 2026-12-01 dashboard snapshot (PWA spec §4.4) — do not present them as a live re-run.
- **PWA artifacts are not evidence of deployment or approval.** A service worker, a manifest, or an icon existing does not prove the PWA is deployed or that its content is approved. Deployment is proven by the gate result verified in the repository (see §6, step 6) and by the live app URL loading.
- **The Library lists and renders the markdowns from both repos — baseline as of app HEAD 092eca1 (2026-12-02), plus this skill: app repo 22 files, library repo 584 files, 606 combined, 27,871,923 bytes.** This skill is the 22nd app-repo markdown, making it 22 / 606. README.md and AGENTS.md are pinned first in a "Start here" section. AGENTS.md is rendered with a table of contents, collapsible sections, and in-document search, and its §15 index (580 rows) is searchable and paginated — never one unbroken scroll. docs/wordpress-posts.md (13,689,381 bytes, the verbatim blog archive) is LISTED, not rendered as one page; the readable units are the 580 individual post files in the library repo. The DeFi tracker skill is readable as a Library document.
- **Repo CI green and the in-app Gates page are different results — do not conflate them.** Repo CI (GitHub Actions gates workflow) is GREEN on main @ 468e247 (run 46714463063, SUCCESS) and GREEN at current HEAD 092eca1 (run #46, https://github.com/jessrsd2025-svg/museintelligence-app/actions/runs/46895655303, SUCCESS, Dec 2, 2026, 7:49 AM CST, all 10 steps passed including compile, unit tests, and the 18-gate checklist). The in-app Gates page shows the web-UI run result: 11 passed, 6 failed, 1 manual — 18 gates total (exit 1) — where the 6 failures are findings inside docs/wordpress-posts.md (the verbatim blog archive), and the repo's own linter run with --exclude docs gives 17 passed / 0 failed / 1 manual (D2). D2 is MANUAL by design; E3's static check reads PASS (see §6) but per-action sign-off stays MANUAL.
- **Linter figures 16/0/2 vs 17/0/1 are different runs, not drift.** The 16/0/2 (D2 and E3 manual) figure is the skill-level linter output on this SKILL.md file. The 17/0/1 (D2 manual) figure is the repo-wide linter run with --exclude docs. They cover different trees — do not treat the difference as drift.
- **Model status is honest.** The model reads "Unavailable — model commit SHA is not pinned" on the Dashboard and anywhere else the model is referenced (Qwen pin candidate a09a35458c702b33eeacc393d103063234e8bc28 is UNAPPLIED, needs Human Supervisor approval plus D2/E3 sign-off). The PWA must not claim the model is live, must not show a chat/generate box, and must not attempt to load model weights on the phone.
- **The PWA spec this section leans on is a workspace note, not a repo file.** museintelligence-mobile-pwa-spec.md (final synced version, 378 lines) is unreviewed and unapproved. Treat it as a draft dependency until the Human Supervisor signs it off at Gate E3; do not cite it as repo authority.
- **The PWA is read-only.** No new write endpoint, no trading, no autonomous publish, no background execution. The two GET write endpoints in the web UI are shown inert in the PWA. The 18 gates apply; PC-001 is fail-closed; market observation is SENTIMENT_ONLY.
- **DeFi content in the PWA is live.** The DeFi tracker §9 (Chainlink oracle eye) and §9.8 (Chainlink + DTCC) are live in the repo @ 1548339638ef88b1cb6ad501dc661d4d936587a9 (25,172 bytes). The skill now also has §9.9 (Polymarket py-sdk read path) live @ 1e3bfa3a27dc549eaee1a7bb77e70566d77e7266 (27,531 bytes / 232 lines). Present them as live repo content.

## 8. Market/DeFi observation rules

- Market and DeFi observation is **not evidence**, **not an execution trigger**, **not a governance exception**, and **not investment advice**. A market signal is crowd sentiment only.
- Observation follows the DeFi tracker skill (skills/defi-tracker/SKILL.md), which emits TOOL-MKT-01 SENTIMENT_ONLY envelopes. The research agent (Chainlink observer) owns observation.
- An envelope must never be cited as proof that an event happened or will happen (trigger: MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE).
- The Polymarket source for the tracker is py-sdk (the unified Python SDK). The older py-clob-client is archived and non-functional — do not use it, do not pull it.
- Oracle data is a market signal (SENTIMENT_ONLY) unless it is a verified attestation (Proof of Reserve / DTCC same-CUSIP entitlement). A price feed and an attestation are different kinds of evidence and must not be conflated.

### Daily DeFi tracker update (Chainlink + DTCC, U.S. Treasury tokenization)

- There is a **daily** DeFi tracker update, **09:00 AM CST (America/Chicago)**, covering Chainlink + DTCC for U.S. Treasury tokenization: DTCC Tokenization Service (DTS) same-CUSIP digital twins including Treasuries, the Collateral AppChain, Fulcrum, and BUIDL + the $100M 24/7 liquidity facility. Scheduled job: cron `daily-defi-tracker-update`; tracked item `goal_f7ade62d0847`.
- The update is a market-observation **delivery to the Human Supervisor** (a short morning note), not a repo mutation: it does **not** push to GitHub and does **not** edit this skill. It emits TOOL-MKT-01 SENTIMENT_ONLY envelopes only.
- It follows the same rules as this section: not evidence, not a trigger, not advice. When timelines conflict, report **both** AppChain timelines (Q4 2026 target vs "early next year" / H1 2027), attributed, never one date. Flag unreconciled figures (e.g., the BUIDL size discrepancy: on-chain reads ~$1.53–1.55B vs the >$2.5B AUM panel claim, unreconciled) rather than picking one. Mark NOT STATED items plainly (DTS volumes, AppChain exact date, Prividium Commander live status).
- A sync check (§9) should account for the latest daily update as a market-observation input, but the update itself is never event evidence and never triggers a gate, a push, or a trade.
- First run delivered Wed 2026-12-02 09:00 CST; the update is ongoing (daily). This subsection was added per the Human Supervisor's direction on 2026-12-02, after the E3 sign-off — it is a post-E3 content update, not part of the E3-approved text.

## 9. How to invoke (a sync check)

When the parent runs a sync check (on a directive, on a shared conversation, or before a PWA build), it loads this skill and follows these steps:

1. Load this skill and confirm the live repo HEADs (app repo and library repo) via the connector or a raw fetch. Record the HEAD SHAs and the retrieval timestamps.
2. Read the live files the sync concerns (AGENTS.md, agents.md, agents/registry.yaml, the relevant skill or doc). Do not use a local snapshot or a cached copy as the source.
3. Compare the two repositories where both are relevant. If they disagree, surface the conflict (state both sides, with commits and timestamps) and do not silently choose one.
4. Check the claim against PC-001 (§5) and the six interdiction triggers (§6). If a trigger fires, quarantine the output and escalate to the Human Supervisor.
5. Run the gate agent's 18-gate check on the sync output (especially A1, A3, B1, B4, C2, D1). A FAIL blocks the sync claim; D2 and E3 are MANUAL (Human Supervisor).
6. Report the live state with provenance (source_id, source_locator, retrieval_timestamp) and the epistemic tag (SOURCE_REPORTED / GENERATED_ANALYSIS). Never present a sync finding as VERIFIED_FACT.

## 10. Hard prohibitions

- **Never invent a claim, an approval, or a deployment.** If the repo does not show it, do not state it. A gate result, a push, a publish, or a PWA deployment is real only when the live repo or the live URL shows it.
- **Never treat a generated artifact as an implemented change.** A spec, a skill file, a migration, or a PWA build output is a file, not a deployed change, until it is pushed and verified live.
- **Never treat a staged change as deployed.** A file that exists only in a staging directory or a local tree is not in the repo. Do not present it as live.
- **Never treat a draft as an approved rule.** A model recommendation (including the ChatGPT draft this skill is derived from) is GENERATED_ANALYSIS until the Human Supervisor approves it. A draft never overrides AGENTS.md.
- **Never substitute a neutral relationship for a prohibited causal predicate.** If a causal claim is rejected (PC-001 fail-closed), do not re-label it as a neutral relationship. A neutral relationship needs its own independent evidence.
- **Never use an unverified file or a stale branch as authoritative.** A file whose SHA is not verified, a branch other than main, or a cached copy is not the live state.
- **Never execute or bypass an unpassed gate.** A FAIL blocks the action. D2 and E3 are MANUAL and cannot be auto-passed. No LLM judge replaces the deterministic gates.
- **Never assume the two repos agree without checking both.** Check the app repo and the library repo; surface a conflict rather than silently choosing one.
- **Never present market observation as evidence or advice.** An envelope is SENTIMENT_ONLY. It is not event evidence, not an execution trigger, not a governance exception, and not investment advice.

## 11. Corrections vs the ChatGPT draft

This skill is derived from a ChatGPT draft ("PWA Specification Summary"), which proposed a synchronization SKILL.md. The draft's principles align with Jesse's governance and were kept (§1, §4, §6, §7, §8, §10). Four items in the draft were drift — wrong against the live repo — and were corrected here. The draft is a model recommendation (SOURCE_REPORTED / GENERATED_ANALYSIS), not a verified fact, and must not be adopted as-is.

1. **AGENTS.md PC-001 disposition.** The draft stated that AGENTS.md still describes a downgrade disposition for prohibited causal relationships. Corrected: AGENTS.md §4 line 61 is fail-closed live (verified against the live file @ 468e247; see §5). The open item is the agents.md §2.5/§6 wording alignment, not AGENTS.md.
2. **Executable subagent names.** The draft named five executable subagents that do not exist in the registry. Corrected: the five are ingest, research, graph, gate, render (agents/registry.yaml v1.0; see §2). The draft's subagent names were replaced; do not use them.
3. **Specialist role names.** The draft listed specialist roles that do not exist in the registry. Corrected: the six specialist responsibility mappings are primary_source_researcher → ingest; graph_context_reader → graph; Chainlink observer → research; provenance_auditor → gate + ProvenanceMiddleware; contradiction_analyst → research + gate; adversarial_critic → gate (see §2). The draft's role names were replaced; do not use them.
4. **Repository framing.** The draft described a separate synchronization-skill repository alongside the app/PWA repo. Corrected: there are two repos (app repo and library repo); the sync skill lives in the app repo under skills/ (see §3). There is no separate sync-skill repo.

**Gemini HOLD review (2026-12-01 ~12:42 CST, AI Studio chat "MuseIntelligence Sync Skill Review").** Gemini confirmed this skill corrects the four drift items above and is well-aligned in principle, but returned HOLD — not ready to save as-is. The real gaps it flagged are addressed in this revision: §7 vs the PWA spec (§7 above), count drift (Document control, §3, §7), Gate E3 (§6), provenance placeholders (§12). Attachment (§2) still needs Human Supervisor approval. Items Gemini flagged that Muse resolved as non-errors: Gemini could not read the live repo in that session (the names and framing were verified against the live repo via the connector instead); its d8080237 "conflict" was a misread (one commit fixed both AGENTS.md §4 and agents.md); 468e247 was the current HEAD at the Dec 1 review (the current HEAD is now 092eca1, 2026-12-02).

## 12. Sources

| source_id | source_locator | retrieval_timestamp | human-reviewed |
| --- | --- | --- | --- |
| SRC-APP-AGENTS-2026-11-25 | AGENTS.md (Tier 2 constitution) @ 468e247b60d340ef741e5a08778479cd3aead818 — §4 fail-closed live | 2026-12-01T18:36:00Z | no |
| SRC-APP-AGENTS-MD-2026-11-28 | agents.md (Tier 4 runtime spec) @ d80802374f0cc23c238a61a30f27fa7b3cf192ac — five subagents, §6 gating rules | 2026-12-01T18:36:00Z | no |
| SRC-REGISTRY-2026-11-28 | agents/registry.yaml (MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0) @ d80802374f0cc23c238a61a30f27fa7b3cf192ac | 2026-11-28 | no |
| SRC-RESEARCH-CONTRACT-2026-11-28 | agents/contracts/research.yaml @ 9a62a86cc7b2b64eb0bfb7013cc85ed9bd722638 (research agent: read_file, write_file, ls, grep; TOOL-GH-01, TOOL-MKT-01; SENTIMENT_ONLY) | 2026-11-28 | no |
| SRC-DEEPAGENTS-0.7.42-2026-11-28 | langchain-ai/deepagents 0.7.42 (pin candidate bbda2294c784600b507551eb7858d42de44b75d8, CANDIDATE) | 2026-11-28 | no |
| SRC-QWEN-HF-2026-11-28 | Qwen/Qwen2.5-7B-Instruct (pin candidate a09a35458c702b33eeacc393d103063234e8bc28, UNAPPLIED) | 2026-11-27T19:21:56Z | no |
| SRC-DEFI-SKILL-2026-12-01 | skills/defi-tracker/SKILL.md (§9 Chainlink oracle eye and §9.8 Chainlink + DTCC live @ 1548339638ef88b1cb6ad501dc661d4d936587a9) | 2026-12-01T18:15:00Z | no |
| SRC-PWA-SPEC-2026-12-01 | museintelligence-mobile-pwa-spec.md (final synced version, 378 lines, 54,090 bytes) — workspace note, not a repo file; unapproved dependency (see §7) | 2026-12-01T18:26:00Z | no |
| SRC-CHATGPT-SYNC-DRAFT-2026-12-01 | ChatGPT "PWA Specification Summary" — corrected SKILLS.md draft for Muse ↔ MuseIntelligence synchronization (share link: chatgpt.com/s/t_6b0f10154c3c8191977c03631858c3cb) — SOURCE_REPORTED / GENERATED_ANALYSIS; principles kept, four drift items corrected (§11) | 2026-12-01T18:24:12Z | no |
| SRC-APP-HEAD-2026-12-02 | museintelligence-app HEAD @ 092eca14cbf454a928308b58e559b9dbb779fb98 — gates GREEN, GitHub Actions run 46895655303 (#46), SUCCESS, 2026-12-02 | 2026-12-02T17:59:00Z | no |
| SRC-DEFI-SKILL-99-2026-12-02 | skills/defi-tracker/SKILL.md §9.9 (Polymarket py-sdk read path) live @ 1e3bfa3a27dc549eaee1a7bb77e70566d77e7266 (27,531 bytes / 232 lines) | 2026-12-02 | no |
| SRC-SKILL-SELF-2026-12-02 | skills/museintelligence-sync/SKILL.md (this skill) — revised 2026-12-02 per Gemini second-verdict fixes (§3 CI run #46, §12 pins, count bump to 22 / 606) and the §8 daily DeFi tracker fold (post-E3, per Human Supervisor direction) | 2026-12-02T18:50:26Z | no |

**SHA resolution (resolved 2026-12-02).** The full 40-hex SHAs were resolved from the live repos via TOOL-GH-01: app HEAD 092eca14cbf454a928308b58e559b9dbb779fb98; library HEAD e274753ccc97520ed345a4b03789d8a667dc14d4. The earlier baseline commit 468e247 resolves to 468e247b60d340ef741e5a08778479cd3aead818. No SHA in this skill was invented: the expanded SHAs above come from the live repos and the recorded push sync records (d8080237, 15483396) and the Hugging Face pin check (Qwen, 2026-11-27). Day-precision timestamps (the 2026-11-28 rows and SRC-DEFI-SKILL-99-2026-12-02) record the day the file was verified; the exact retrieval time was not recorded — re-verify at the next sync rather than treating the day as a precise time.

Epistemic tag for this skill: SOURCE_REPORTED / GENERATED_ANALYSIS. Nothing in this skill is a verified fact until the Human Supervisor signs off at Gate E3.
