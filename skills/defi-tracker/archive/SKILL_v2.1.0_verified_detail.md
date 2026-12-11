# DeFi Tracker — Skill

## Document control

- **Skill file:** `skills/defi-tracker/SKILL.md` (first skill in the repo; the `skills/` directory does not yet exist).
- **Status:** SOURCE_REPORTED / GENERATED_ANALYSIS. Human-reviewed: no. This skill is not a verified fact until the Human Supervisor signs off at Gate E3.
- **Owner agent:** research (Chainlink observer responsibility mapping).
- **Tool:** TOOL-MKT-01 — `museintelligence/market.py`, output contract `templates/06_market_sentiment_envelope.json`.
- **Harness baseline:** Deep Agents 0.7.42. Pin candidate `bbda2294c784600b507551eb7858d42de44b75d8` (CANDIDATE — re-verify via TOOL-GH-01 at Gate A3 before install; not an applied pin).
- **Runtime model:** Qwen/Qwen2.5-7B-Instruct. Pin candidate `a09a35458c702b33eeacc393d103063234e8bc28` (UNAPPLIED — needs Human Supervisor approval).
- **Human Supervisor:** Jesse Marshall.

## 1. Purpose and scope

This skill defines DeFi market-signal observation for the research agent. It reads public DeFi market snapshots and emits TOOL-MKT-01 sentiment envelopes.

What counts as a DeFi market signal:

- Prediction-market odds on a DeFi outcome, as reported by the provider.
- Liquidity depth in USD at snapshot time, as reported by the provider.
- Implied probability derived from market odds (0.0–1.0).
- Crowd sentiment as reported by the provider in a public market snapshot.

Scope is observation only. The skill is not event evidence, not trading, not execution, not a causal claim, and not a verified fact. A market signal is a crowd-sentiment snapshot; it never substantiates that an event happened or will happen.

## 2. Which agent uses this skill (explicit attachment)

The research agent uses this skill. The Chainlink observer responsibility maps to research (`agents/registry.yaml`, six specialist responsibility mappings).

The general-purpose subagent is DISABLED (`agents/registry.yaml`: `general_purpose_subagent.enabled: false`). Custom subagents do NOT inherit skills from the parent agent; only the general-purpose subagent inherits parent skills, and it is disabled. Therefore this skill must be explicitly attached to the research agent contract (`agents/contracts/research.yaml` and `agents/registry.yaml`). The research agent's spec lists this skill by path (`skills/defi-tracker/SKILL.md`). The parent does not pass it implicitly, and the skill is not available to any other subagent unless its contract lists it.

SkillsMiddleware is optional and read-only; it serves skills from `/skills/` (assembly slot 12, tail). Isolated subagents do NOT inherit the parent's custom middleware, so the research agent spec must also explicitly include ProvenanceMiddleware and AequitasGateMiddleware (`agents.md` §3.6).

The research agent's tools for this skill are `read_file`, `ls`, `grep`, TOOL-GH-01, and TOOL-MKT-01. Its write access is limited to `/data/documents/notes/**` (`write_file` create-only on new note files). No other subagent may use this skill.

## 3. TOOL-MKT-01 output contract (the envelope)

Every observation is emitted as a sentiment envelope conforming to `templates/06_market_sentiment_envelope.json` (JSON Schema, draft 2020-12). Validation is performed by `museintelligence/market.py` (`validate_envelope`): the stdlib guard always runs, and the JSON Schema check runs when the `jsonschema` package is installed.

The 11 required fields:

| # | Field | Type / rule |
| --- | --- | --- |
| 1 | `market_id` | String, non-empty. Identifier of the prediction market as reported by the provider. |
| 2 | `provider_locator` | String, non-empty. Locator of the provider and market. |
| 3 | `snapshot_timestamp_utc` | String, date-time. UTC timestamp of the public snapshot read. |
| 4 | `implied_probability_float` | Number, 0.0–1.0. Implied probability from the market snapshot. |
| 5 | `liquidity_depth_usd` | Number, >= 0. Liquidity depth in USD at snapshot time. |
| 6 | `epistemic_tag` | Const `SENTIMENT_ONLY`. Hardcoded. |
| 7 | `graph_mutation_authorized` | Const `false`. Hardcoded. A sentiment envelope can never authorize a graph mutation. |
| 8 | `human_review_required` | Const `true`. Hardcoded. Human review is required before any use beyond a sentiment overlay. |
| 9 | `source_id` | String, non-empty. Immutable identifier for the envelope. |
| 10 | `source_locator` | String, non-empty. Stable locator for the source snapshot. |
| 11 | `retrieval_timestamp` | String, date-time. UTC retrieval timestamp. |

Optional fields: `confidence_weight` (when present, must be 0.0); `tool_id` (when present, must be `TOOL-MKT-01`). No other fields are allowed (`additionalProperties: false`).

Hardcoded invariants, enforced twice — by the stdlib guard in `museintelligence/market.py` and by the schema: `epistemic_tag` is `SENTIMENT_ONLY`; `graph_mutation_authorized` is `false`; `human_review_required` is `true`; `confidence_weight` is `0.0` when present.

Example envelope (illustrative only; the `example.invalid` domain is reserved and not a real market):

```json
{
  "market_id": "EXAMPLE-MARKET-002",
  "provider_locator": "https://example.invalid/markets/EXAMPLE-MARKET-002",
  "snapshot_timestamp_utc": "2026-11-25T12:00:00Z",
  "implied_probability_float": 0.62,
  "liquidity_depth_usd": 125000.0,
  "epistemic_tag": "SENTIMENT_ONLY",
  "graph_mutation_authorized": false,
  "human_review_required": true,
  "confidence_weight": 0.0,
  "source_id": "SRC-EXAMPLE-MKT-002",
  "source_locator": "https://example.invalid/markets/EXAMPLE-MARKET-002",
  "retrieval_timestamp": "2026-11-25T12:00:00Z",
  "tool_id": "TOOL-MKT-01"
}
```

## 4. DeFi observation method

1. Read the public market snapshot (read-only). Record the provider locator and the snapshot timestamp. Use only public snapshots; no authenticated or private feeds; no on-chain writes.
2. Extract `market_id`, implied probability, and liquidity depth in USD from the snapshot. Record the numbers exactly as the provider reports them; never adjust them, never infer values the provider did not report.
3. Record the provenance triad for the observation: a unique `source_id`, a stable `source_locator`, and a UTC `retrieval_timestamp`. If any of the three is missing, the observation is INCOMPLETE_PROVENANCE: stop, emit no envelope, and route the observation to quarantine (`data/quarantine.json`) for Human Supervisor review.
4. Build the envelope with all 11 required fields and the hardcoded invariants (`epistemic_tag` `SENTIMENT_ONLY`, `graph_mutation_authorized` `false`, `human_review_required` `true`, `confidence_weight` `0.0`).
5. Validate the envelope with `museintelligence/market.py` (`validate_envelope`). If validation fails, emit no envelope. Route the failed envelope to quarantine and escalate to the parent with the validation errors.
6. Tag the research report GENERATED_ANALYSIS and the envelope SENTIMENT_ONLY. Hand the envelope to the gate agent for the 18-gate check (especially B2). Every output stays SOURCE_REPORTED / GENERATED_ANALYSIS until the Human Supervisor signs off at Gate E3.

### Fallback and error handling

On error (unreadable snapshot, missing provenance, failed validation, or a fired interdiction trigger): stop the observation, quarantine the partial output, and escalate to the parent with the reason. The fallback is always quarantine plus escalation, never silent emission and never an unvalidated envelope. If a provider is unreachable, retry once from the recorded provider locator; if it still fails, escalate and move on — never substitute a different provider's numbers.

## 5. Hard prohibitions

- **Never event evidence.** A market signal is crowd sentiment only (trigger: MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE). An envelope must never be cited as proof that an event happened or will happen.
- **Never a causal claim.** The prohibited relationship types are CONTROLS, OWNS, FINANCES, and EXECUTES_C2 (PC-001 fail-closed, approved by the Human Supervisor 2026-11-28). Describe observation only: a market reports odds; a market does not control an outcome. If a causal claim is attempted, reject it and quarantine the assertion (fail-closed). A rejected causal claim is never re-labelled as a neutral relationship.
- **Never a graph mutation.** `graph_mutation_authorized` is `false` and `c2_mutation_authorized` is `false`. This skill never authorizes a graph write. No Neo4j writes, no registry writes, no envelope writes to the graph.
- **Never autonomous publish, trade, or execute.** No trades, no orders, no transactions, no Git push, no WordPress publish, no Neo4j migration. External actions are parent- and human-signed actions only.
- **Never treat sentiment as a verified fact.** An envelope is SENTIMENT_ONLY. No subagent and no model ever assigns VERIFIED_FACT. Promotion to VERIFIED_FACT is forbidden without a recorded Gate E3 human review.
- **Verification is mandatory.** Every observation requires its provenance triad and a gate check. There is no path that omits verification. If verification fails, the observation is quarantined and escalated — it is never emitted unvalidated.

## 6. Governance

Six-tier precedence, highest first: Human-Approved Policy; AGENTS.md; AEQUITAS Gate; Task Contract; CHAIN.md Dispatch; Model Preference. A higher tier wins unconditionally.

The 18-gate checklist applies to every envelope and every research report. Gates most relevant to this skill:

| Gate | Name | How this skill meets it |
| --- | --- | --- |
| A1 | Immutable Identifiers | Provenance triad on every envelope. |
| A3 | Pinned Dependencies | No floating branch or tag refs; pins are 40-hex SHAs via TOOL-GH-01. |
| B1 | No Silent Upgrades | No promotion to VERIFIED_FACT without Gate E3. |
| B2 | Market & Oracle Containment | Envelopes are SENTIMENT_ONLY; `graph_mutation_authorized` false; `human_review_required` true; `confidence_weight` 0.0. |
| B4 | Summary Isolation | Generated content is labelled GENERATED_ANALYSIS; a generated report is never substituted for a verbatim source passage. |
| C1 | Zero Autonomous Mutations | `graph_mutation_authorized` is false. |
| C2 | Non-Causal Edges Only | No causal predicates as relationships. |
| D1 | No Skill Smells | No loophole that lets an agent omit verification; every observation requires provenance plus a gate check, with fallback and escalation on error. |
| D2 | Context vs. Authorization Separation | MANUAL — Human Supervisor. |
| D3 | Air-Gap & Telemetry Safety | No unauthorized outbound calls; this skill reads public snapshots only. |
| E1 | Deterministic Routing | Incomplete provenance routes to quarantine. |
| E2 | Audit Trail Completeness | Quarantined items carry a decision rationale and human review required. |
| E3 | Human Sign-Off | MANUAL — Human Supervisor; required before any promotion, graph mutation, or external publish. |

Six interdiction triggers, enforced by AequitasGateMiddleware and `museintelligence/gates.py`: INCOMPLETE_PROVENANCE; SIMILARITY_IS_NOT_CORROBORATION; MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE; GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE; PROHIBITED_CAUSAL_RELATIONSHIP; SILENT_EPISTEMIC_UPGRADE. Any trigger firing inside the research agent halts the observation; the report is quarantined and the parent cannot consume it.

"Trust the LLM" is not adopted. The model is a reasoning engine only (Tier 6). Boundaries are enforced deterministically outside the model by AequitasGateMiddleware, ProvenanceMiddleware, and FilesystemPermission guards. No subagent grades its own work; no LLM judge replaces the deterministic gates.

Human Supervisor: Jesse Marshall. Holds D2 adjudication, E3 sign-off, epistemic promotion, consequential-action approval, and governance-policy amendment. The Human Supervisor is outside the registry and is not an autonomous subagent.

## 7. How to invoke (research agent usage)

When the parent delegates a DeFi market-observation task to the research agent, the research agent loads this skill (`skills/defi-tracker/SKILL.md`) and follows §4. It returns a ResearchReport (`response_format`) with `findings[]` (each tagged SOURCE_REPORTED or GENERATED_ANALYSIS with `source_id`, `source_locator`, `retrieval_timestamp`) and `sentiment_envelopes[]` (each SENTIMENT_ONLY, `confidence_weight` 0.0, `graph_mutation_authorized` false).

1. Load this skill and confirm the research agent contract lists it.
2. Read the public snapshot and emit the envelope per §4.
3. Return the ResearchReport to the parent; the parent routes it to the gate agent before any use.

## 8. Sources

| source_id | source_locator | retrieval_timestamp | human-reviewed |
| --- | --- | --- | --- |
| SRC-APP-AGENTS-2026-11-25 | AGENTS.md @ 01d10f8 (Tier 2 constitution) | 2026-11-25T00:00:00Z | no |
| SRC-APP-SPEC-2026-11-25 | data/renderings/museintelligence-icd203-gemini-spec.md @ 01d10f8 | 2026-11-25T00:00:00Z | no |
| SRC-LANGCHAIN-PROPOSAL-2026-11-26 | docs/langchain_deep_agents_subagents.md | 2026-11-26T00:00:00Z | no |
| SRC-DEEPAGENTS-0.7.42-2026-11-28 | langchain-ai/deepagents 0.7.42 (pin candidate bbda2294, CANDIDATE) | 2026-11-28T00:00:00Z | no |
| SRC-QWEN-HF-2026-11-28 | Qwen/Qwen2.5-7B-Instruct (pin candidate a09a3545, UNAPPLIED) | 2026-11-28T00:00:00Z | no |
| SRC-REGISTRY-2026-11-28 | agents/registry.yaml (MUSE-ICD203-DEEPAGENTS-REGISTRY v1.0) | 2026-11-28T00:00:00Z | no |
| SRC-MARKET-2026-11-23 | museintelligence/market.py and templates/06_market_sentiment_envelope.json (TOOL-MKT-01) | 2026-11-23T00:00:00Z | no |
| SRC-CHAINLINK-LINKNYC-2026-10-29 | Chainlink Link:NYC Live (Oct 29, 2026) — video https://www.youtube.com/live/5WLMVKkv2Ss; full summary in the workspace notes | 2026-10-29T00:00:00Z | no |
| SRC-CHAINLINK-ASSET-MANAGERS-PLAYBOOK-2026-10-29 | Chainlink Link:NYC — "The Asset Manager's Playbook" (BlackRock, Fidelity, Morgan Stanley), video https://youtu.be/ja7A34DugQQ; full analysis in the workspace notes | 2026-10-29T00:00:00Z | no |
| SRC-CHAINLINK-DTCC-COLLATERAL-2026-10-29 | Chainlink Link:NYC — "From Market Hours to Market Infrastructure: Enabling 24/7 Collateral Mobility" (DTCC, ICE, FTSE Russell, Cboe, Chainlink), video https://www.youtube.com/watch?v=XUwTMsOqs9Y | 2026-10-29T00:00:00Z | no |
| SRC-DTCC-CONNECTIVE-TISSUE-2026-09 | DTCC — "The Connective Tissue of Digital Finance" (white paper, September 2026) | 2026-09-01T00:00:00Z | no |
| SRC-SKILL-SELF-2026-12-01 | skills/defi-tracker/SKILL.md (this skill) | 2026-12-01T00:00:00Z | no |
| SRC-POLYMARKET-PYSDK-2026-12-01 | Polymarket/py-sdk (official unified Python SDK, `polymarket-client==0.15.0`); `examples/market_prices.py` at main (commit 3f2b3f5); docs.polymarket.com "Prices and Order Books" | 2026-12-01T17:51:00Z | no |

Epistemic tag for this skill: SOURCE_REPORTED / GENERATED_ANALYSIS. Nothing in this skill is a verified fact until the Human Supervisor signs off at Gate E3.

## 9. Chainlink oracle eye (Libertas OODA)

Chainlink is the oracle eye for the Libertas OODA DeFi tracker: it supplies the market data the tracker observes in the OODA Observe step. The parameters below are set from the Chainlink Link:NYC event (Oct 29, 2026), source SRC-CHAINLINK-LINKNYC-2026-10-29. They are SOURCE_REPORTED from that event; nothing here is VERIFIED_FACT.

### 9.1 Price source

- **Data Feeds (push, onchain)** for lending and collateral valuation: the tracker reads prices published directly onchain through Data Feeds where it needs an onchain published price (collateral, liquidation).
- **Data Streams (pull, sub-second)** for high-frequency and prediction-market resolution: the tracker retrieves low-latency pricing offchain directly through Data Streams when needed. Data Streams deliver information only when trades execute (pull), enabling sub-second updates. Data Streams reports identify the current market session and include bid and ask prices during open sessions.

### 9.2 Chainlink 24/7 (continuous pricing)

- Use Chainlink 24/7 as the continuous price series for equities, commodities, and other real-world assets.
- **Weekday session data (24/5):** pre-market, regular, post-market, and overnight sessions.
- **Off-hours reference:** from 8:00pm ET Friday to 8:00pm ET Sunday and on market holidays, the price uses quotes from multiple top perpetual-futures (perp) venues, with stale-data filtering and outlier limits. Treat the off-hours reference as a derivatives-derived reference, not a live cash-market quote from the closed traditional exchange.
- **Session-aware stitching:** Chainlink connects the sources using session-aware stitching, which manages transitions between pricing sources as market sessions change.
- **Data partners for 24/7:** FTSE Russell, ICE, S&P Global Ratings, Tradeweb, Deutsche Börse, SIX, SGX FX.
- **Launch adopter:** Aave, using Chainlink 24/7 Data Feeds to price tokenized RWAs used as collateral on Horizon, starting with high-volume US equities.
- **Session awareness:** consume the Data Streams market-session identifier and bid/ask spread so the tracker can adapt risk settings when sessions change or liquidity thins.

### 9.3 Prediction-market resolution (Polymarket pattern)

- Resolve short-duration prediction markets on Chainlink Data Streams with a time-weighted average price (TWAP) reference to reduce manipulation, orchestrated through the Chainlink Runtime Environment (CRE).
- Reference pattern: Polymarket's 15-minute gold and silver up/down markets resolve on XAU/USD and XAG/USD Data Streams. Chainlink is Polymarket's official oracle for high-speed up/down markets.
- The tracker observes resolution feeds; it does not resolve markets itself and does not place bets.

### 9.4 Proof of Reserve (PoR) — attestation, not price

- Use Proof of Reserve as a backing attestation input for tokenized assets and stablecoins, verified against the PoR feed. PoR attests that a tokenized asset's onchain representation matches its underlying backing.
- Do NOT treat a price feed as proof of backing, and do NOT treat a PoR attestation as a price. The two are different kinds of evidence and must not be conflated.
- **NOT STATED (do not set from the video):** PoR heartbeat, attestation cadence, reserve-audit frequency, and per-asset PoR parameters were not stated at Link:NYC. Source them from Chainlink's Proof of Reserve documentation for the specific asset before using a PoR feed.

### 9.5 Cross-chain (CCIP 2.0) and compliance (ACE)

- **CCIP 2.0** is the interoperability layer for moving tokenized assets and collateral across chains. It is the only interoperability solution stated to meet ISO 27001 and SOC 2 Type 2 institutional security standards. DTCC uses it as its interoperability layer (Ethereum and Solana called out).
- **NOT STATED (do not set from the video):** per-chain CCIP lane list, per-lane fees, and transfer limits were not stated. Do not assume a lane or fee schedule from the video.
- **ACE (Automated Compliance Engine)** is the compliance layer for tokenized-asset operations. **NOT STATED:** no ACE rule or parameter values were stated. Do not set ACE rules from the video.
- **CRE (Chainlink Runtime Environment)** orchestrates transaction lifecycles and the golden record (for example, the 11-step CustodySync loan flow and Fulcrum's cross-chain financing). The tracker observes CRE-orchestrated flows; it does not orchestrate them.

### 9.6 Provenance of every oracle data point

- The tracker records the provenance of every oracle data point (feed, session, timestamp, source) in the envelope's provenance triad. A stale or wrong price is a solvency risk, not just a data-quality issue.
- (From the event: FTSE Russell's Kristen Mierzwa — data provenance matters when a data point triggers a smart contract or collateral movement; Robinhood's Johann Kerbrat — if the data is wrong or delayed, catastrophe can happen.)
- **NOT STATED (do not set from the video):** per-feed heartbeat intervals and deviation thresholds for individual Data Feeds were not stated. Source them from Chainlink's Data Feed documentation for the specific feed before relying on a feed's freshness.

### 9.7 Governance fit

- Oracle data is a market signal (SENTIMENT_ONLY in the tracker's TOOL-MKT-01 terms) unless it is a verified attestation (PoR / DTCC same-CUSIP entitlement). A 24/7 reference price is a pricing input for risk management; the DTCC digital twin carries legal entitlements. The two are different kinds of evidence and must not be conflated.
- All oracle parameters above are SOURCE_REPORTED from Link:NYC. Nothing here is VERIFIED_FACT until the Human Supervisor signs off at Gate E3.

### 9.8 Chainlink + DTCC — institutional collateral and the attestation model

Chainlink is DTCC's data and interoperability partner for tokenized collateral. This subsection records what Chainlink is doing with DTCC, from the Link:NYC fireside (SRC-CHAINLINK-LINKNYC-2026-10-29), the Asset Manager's Playbook panel (SRC-CHAINLINK-ASSET-MANAGERS-PLAYBOOK-2026-10-29), the collateral-mobility fireside (SRC-CHAINLINK-DTCC-COLLATERAL-2026-10-29), and DTCC's white paper (SRC-DTCC-CONNECTIVE-TISSUE-2026-09). All SOURCE_REPORTED. Note: the Asset Manager's Playbook video is a tokenized-funds panel (BlackRock, Fidelity, Morgan Stanley) — DTCC is not a participant in it; its DTCC connection is the demand side (tokenized funds as collateral). Its full verbatim transcript was not retrievable; the panel is covered from its description, agenda, live-blog, and recaps of the BlackRock content.

- **DTCC Tokenization Service (DTS).** DTCC launched its Tokenization Service on Oct 28, 2026 (SEC no-action letter Dec 2025, after 18–24 months of work; 30+ firms in live production trades July 2026). It mints same-CUSIP, same-entitlement digital twins of DTC-held assets — select Russell 1000 constituent stocks, major-index ETFs, and US Treasuries (34 tokenized securities). The token IS the asset (same legal entitlements), not a receipt. For the tracker, the same-CUSIP digital twin is the TradFi-side attestation — the equivalent of a Proof of Reserve attestation on the DeFi side. A price feed tells you what an asset is worth; the same-CUSIP twin tells you the token IS the asset. Do not conflate the two.
- **Collateral AppChain.** DTCC's shared blockchain infrastructure for near-real-time movement, valuation, and settlement of tokenized collateral, built on Chainlink's data standard and the Chainlink Runtime Environment (CRE). It automates 24/7 collateral management workflows. Timeline: Q4 2026 production target (fireside coverage) and H1 2027 go-live (DTCC takeaway) — two attributed dates; present both, do not present a single date.
- **Fulcrum.** The Chainlink + DTCC end-to-end financing solution: CRE (orchestration) + CCIP (cross-chain) + Data Streams (collateral valuation). Chainlink helps create, deploy, and manage a mirror-asset version of the tokenized collateral and a financing request contract across multiple chains. The pricing service inside the AppChain does not have to be Chainlink's — but the data must go in to build the golden record. Worked example: a cash-lending transaction with tokenized Microsoft stock as collateral; the reverse flow is securities lending with a tokenized money market fund as collateral. A tokenized fund such as BlackRock's BUIDL (launched March 2024, ~8 blockchains expanding toward 12, > $2.5B AUM; $100M 24/7 atomic-swap liquidity facility with Securitize and Ethena Labs, $50M seed) is the live collateral-leg example — a tokenized fund usable as 24/7 collateral/cash outside market hours.
- **CCIP 2.0 as DTCC's interoperability layer.** DTCC deliberately chose NOT to build its own L1 or a DTC utility coin; it needed an interoperability layer to connect the L1s its member firms want to use, and Chainlink helped build that layer. Interoperability between Ethereum and Solana is called out as a critical requirement. CCIP 2.0 is the only interoperability solution stated to meet ISO 27001 and SOC 2 Type 2.
- **The two oracle functions for collateral.** Chainlink's oracle network supplies (1) real-time valuation and (2) eligibility on-chain for tokenized collateral (Russell 1000 universe, FX, precious metals, FTSE Russell index data). The tracker records the provenance of every oracle data point (feed, session, timestamp, source) — a data point that triggers a smart contract or collateral movement must be traceable to its source.
- **Collateral and repo economics (the observed signal).** DTCC holds ~$115T in securities and settles $20T/day; $30T is placed on-chain; $114T in corporate assets is the untapped collateral source. Member firms estimate tokenized repo can save 20–30% of balance-sheet capacity. The tracker observes collateral mobility (movement, valuation, eligibility, repo) — not token issuance. (DTCC's own framing: "selling collateral mobility rather than the token.")
- **Open problem — gross-vs-net settlement.** Blockchain settles gross; DTCC settles net (it nets down 98% of the trades it sees; there is not enough cash in the universe to settle gross). This is an open problem DTCC is working on with Chainlink and others, not a solved one. The tracker treats settlement as a risk dimension, not a solved one. Do not present it as resolved.
- **NOT STATED:** per-feed heartbeat/deviation thresholds, PoR numeric parameters, CCIP lane/fees, and ACE rule values were not stated in these videos. Source them from Chainlink's documentation.

### 9.9 Polymarket market-data read path (py-sdk, observation-only)

- **SDK:** Polymarket/py-sdk, the official unified Python SDK — `pip install "polymarket-client==0.15.0"` (Python 3.11+). Pin the version: the SDK is 0.x and its README warns minor releases may include breaking changes. Re-check the latest release at install time; do not float it.
- **Supersedes:** Polymarket/py-clob-client is ARCHIVED and its README states it "is no longer functional and should not be used for new or existing integrations." Do NOT use it. The stopgap py-clob-client-v2 package is deprecated too.
- **Read-only client only:** `PublicClient()` (sync) or `AsyncPublicClient()` — no keys, no account, no private key. Discovery via `list_markets()` / `get_market(url=...)`.
- **Methods the tracker may use** (all from the official credential-free example `examples/market_prices.py` at main):
  - `get_order_book(asset_id=...)` — resting bids and asks (`.bids` / `.asks`).
  - `get_price(asset_id=..., side="BUY")` — best executable price (BUY = lowest ask; SELL = highest bid).
  - `get_midpoint(asset_id=...)` — (best bid + best ask) / 2, the reference price for the envelope.
  - `get_spread(asset_id=...)` and `get_last_trade_price(asset_id=...)` — spread and last traded price/side (None if the outcome has never traded).
- **asset_id:** one identifier per outcome — `token_id` for CTF markets, `position_id` for Protocol V2 markets (`yes.position_id if market.version == "v2" else yes.token_id`).
- **Naming:** the Python SDK uses `get_*`. Polymarket's docs page lists `fetchOrderBook()` / `fetchPrice()` / `fetchMidpoint()` — those are the TypeScript SDK names. Do not copy `fetch*` names into Python code. Batch variants were not confirmed in Python — do not use them until confirmed from `src/polymarket/clients/public.py` or an example.
- **Out of scope (hard prohibition, §5):** `SecureClient`, order creation/cancellation, wallet flows, and Perps APIs (experimental per the README). The tracker observes prices and books; it never trades. Polymarket/agents (autonomous trading) remains off-limits.

## 10. App landing page — Live Feed and stablecoin snapshot (added 2026-12-06, Human Supervisor direction)

The MuseIntelligence app (PWA) landing page — the Dashboard, the first screen after installation — shows the Live Feed. It is the same daily feed the tracker publishes to the blog Live Feed page, carried into the app so a user who just installed the app sees the current numbers immediately, without opening the blog first.

### 10.1 What the landing page Live Feed shows

- **The daily investment and trading snapshots from the blog daily update.** The same numbers the 09:00 CST tracker run publishes to the blog Live Feed page each morning: Chainlink + DTCC Treasury tokenization, BUIDL and the tokenized Treasury/MM funds, Polymarket, and the crypto-algorithms baseline. Every number carries its source and date. The feed is a daily snapshot, refreshed once a day by the 09:00 tracker run — never a live tick, never a live price widget.
- **The app Library link under the feed**, so the user can open the full Library (all markdowns) from the landing page.
- **A link to the blog Live Feed page** (`https://jessrsdincyahoocom.wordpress.com/live-feed/`) and to the Buyer Tools and Trading Tools pages, for the full reference.
- **The same scope note as the blog feed:** SENTIMENT_ONLY (TOOL-MKT-01). Observation only. Market signals, never event evidence, never a causal claim, never trading advice, never a trade. All claims SOURCE_REPORTED until Human Supervisor sign-off at Gate E3.

### 10.2 Stablecoin snapshot — who, what, when, where, how, why

The landing page Live Feed carries a brief statistical stablecoin snapshot, answering who / what / when / where / how / why for stablecoin purchases. It is observation only (SENTIMENT_ONLY). It makes no recommendation, contains no "buy this" language, and is not trading or investment advice. Every figure carries its source and date; anything unverified is marked NOT STATED, not filled in by inference.

- **Who — who buys and holds stablecoins.** The market is concentrated in two issuers: USDT ~59% and USDC ~24% of stablecoin supply (DefiLlama, Aug 13, 2026). Holders include DeFi users, exchanges, tokenized-fund investors (BUIDL and other tokenized Treasury/MM funds settle and pay in stablecoins), and institutions using them for 24/7 settlement. Holder counts and per-issuer holder breakdowns: NOT STATED unless a named source reports them.
- **What — what a stablecoin is.** A USD-pegged token, backed 1:1 by reserves. Under the GENIUS Act (signed July 18, 2025; effective January 18, 2027), a payment stablecoin must hold 100% reserve backing in cash and short-term Treasuries, redeem daily at par, and publish monthly attestations. A stablecoin is a tokenized dollar for settlement and collateral, not an investment return — its yield, where one exists, comes from the reserve assets (e.g. a tokenized Treasury fund), not from the stablecoin itself.
- **When — when the rules and the market changed.** GENIUS Act signed July 18, 2025; effective January 18, 2027. Market supply ~$308B (Aug 13, 2026, DefiLlama). Citi base case: $1.9T by 2030. The tracker reports the current supply and the GENIUS Act dates with their source; it does not project a supply figure beyond a named source's published forecast.
- **Where — where stablecoins live.** On-chain (Ethereum and other L1s/L2s), on exchanges, in DeFi (lending, collateral, liquidity), and as the settlement leg for tokenized Treasury/MM funds (BUIDL's $100M 24/7 facility swaps BUIDL↔USDC atomically outside market hours). Chain-level supply splits: NOT STATED unless a named source reports them.
- **How — how a stablecoin purchase works (observed, never executed).** A buyer acquires a stablecoin on an exchange or on-chain (swap, mint, or transfer), holds it in a wallet, and redeems it at par with the issuer (daily redemption at par under the GENIUS Act). The tracker observes the mechanism; it never executes a purchase, never holds a key, never moves funds. Fees, minimums, and eligibility for any specific issuer: NOT STATED unless a named source reports them.
- **Why — why people buy and hold them.** Stable value (a dollar that does not move with crypto prices), 24/7 settlement outside market hours, collateral use (only ~6% of $46B in tokenized assets is used as collateral today — RedStone estimate, Dec 2, 2026, not DTCC data; 2027 is framed as the year of utilization), and DeFi access. The tracker reports the stated reasons as observed market behaviour; it does not endorse any reason as a recommendation.

### 10.3 Refresh and provenance

- The landing page Live Feed refreshes on the same daily cadence as the blog Live Feed page: the 09:00 CST tracker run. The app shows the snapshot's date and time ("Last updated: <date> — 09:00 CST daily tracker run") and the next refresh time. If nothing new happened in a section, the feed says so in one line rather than padding or fabricating.
- Every number on the landing page feed carries its source and date, exactly as on the blog Live Feed page. The app does not invent a number, a price, or a market call.
- The stablecoin snapshot figures are the verified facts in §10.2 (GENIUS Act dates and rules; DefiLlama supply and shares; Citi base case; RedStone collateral-use estimate). Any figure not in §10.2 or not from the day's tracker run is NOT STATED.
- The landing page feed is read-only. It does not trade, does not place an order, does not hold a key, does not move funds, and does not link to a buy/trade execution flow. Links out go to the blog pages and to public documentation (Chainlink docs, Polymarket, Castle Labs, Chronicle Labs) — never to an exchange checkout or a wallet.

### 10.4 Governance fit

- The landing page Live Feed and stablecoin snapshot are market signals (SENTIMENT_ONLY, TOOL-MKT-01), unless a figure is a verified attestation (PoR / DTCC same-CUSIP entitlement). A stablecoin supply figure is a market observation; a GENIUS Act rule is a published statute, not a market signal — cite the statute, not the market, for the rule.
- No causal claim (PC-001 fail-closed). A stablecoin does not "cause" a market outcome; the tracker describes observation only.
- All claims SOURCE_REPORTED until Human Supervisor sign-off at Gate E3. The stablecoin snapshot is not trading advice, not investment advice, and not a recommendation.
