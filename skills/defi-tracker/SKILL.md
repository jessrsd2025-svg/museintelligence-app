---
name: defi-tracker
title: MuseIntelligence Market Signal & Gated Execution
version: 2.3.0
keyphrase: MUSE_ATTESTED_GRAPH_ONE_TWIN_GATE_E3
scope: MULTI_ASSET_CAPITAL_MARKETS_DEFI_AND_COLLATERAL_PILOT
execution_mode: PROPOSE_AND_GATE_E3
graph_mutation_policy: APPEND_ONLY_PC001_STRICT
embedding_policy: RETRIEVAL_ONLY
trade_authority: PRINCIPAL_GATE_E3_LIVE_OR_SIGNED_MANDATE
gsa_collateral_scope: PROPOSED_PILOT_NOT_CURRENT_GSA_PRACTICE
supersedes: v1 (SENTIMENT_ONLY / graph_mutation_authorized=false archived in git history at main~1:skills/defi-tracker/SKILL.md)
---

# MuseIntelligence Market Signal & Gated Execution Skill

## Operating Principle: Authorized Human Stand-In

MuseIntelligence acts as an authorized stand-in for the human principal—neither an autonomous agent nor a passive dashboard.

- **Human Remains Principal:** The human principal owns all accounts, authors every mandate, and retains revocable control at all times.
- **Delegated Scope, Limits & Duration:** Every action operates inside explicit venue, instrument/CUSIP, dollar cap, slippage, haircut, Health Factor, and UTC expiration bounds. No silent auto-renewal.
- **Two-Track Gate E3:** Every trade or collateral action runs under either explicit per-action principal approval (`E3-LIVE`) or signed pre-authorized bounds (`E3-MANDATE`) that fail closed to `E3-LIVE` on any violation.
- **Revocable Control & Receipts:** Instant principal revocation, synchronous global/per-venue Kill Switch (`Gate E2/E4`), and SHA-256 receipts (`content_sha256`) on every signal, mandate, pledge, and execution.
- **Legacy Supersede Note:** This v2.3.0 specification intentionally supersedes the legacy `SENTIMENT_ONLY` and `graph_mutation_authorized=false` prohibitions while preserving operational Chainlink, DTCC, Polymarket, Aave, and BUIDL rail details below. The prior v1 file remains preserved verbatim in git history (`git show main~1:skills/defi-tracker/SKILL.md`).

---

## Factual Scope & Language Policy

- **DTCC & Chainlink Live Infrastructure:** DTCC's Tokenization Service went live on October 28, 2026 under the December 11, 2025 SEC Staff No-Action Letter, creating 1:1 DTC-backed tokenized securities sharing the same CUSIP (including U.S. Treasuries, Russell 1000 equities, and major ETFs). DTCC and Chainlink are deploying 24/7 collateral mobility and Runtime Environment (CRE) attestation rails.
- **Proposed GSA Collateral Pilot:** GSA does not currently accept DTCC tokenized securities as contract collateral under FAR Part 28 / 31 CFR Part 225. All GSA collateral pledge workflows in this skill and `collateral_twin.py` are proposed pilot specifications (`PROPOSED_PILOT_NOT_CURRENT_GSA_PRACTICE`).
- **Plain Human Language (ICD203-Free on GSA Surfaces):** Never output intelligence-community estimative terms ("high/moderate confidence", "likely", "analytic assessment") on GSA or vendor surfaces. Display verified registry statuses, UTC timestamps, source citations, price/rate bands, haircutted dollar values, and documented gaps.

---

## Five-Tier Epistemic Signal Taxonomy (23 Established Market Signals)

| Tier | Epistemic Class | Canonical `SignalType` Values | Gate B2 & Execution Rule |
| :--- | :--- | :--- | :--- |
| Tier 1 | `TRADED_FACT` | `TRADED_PRICE_VOLUME`, `ORDERBOOK_DEPTH_SPREAD`, `QUOTES_AND_EXECUTIONS`, `AUCTION_RESULT`, `FX_SPOT_FORWARD`, `COMMODITY_MARKET` | Cleared prints, firm quotes, live books, auction stop-outs; primary evidence for trade staging. |
| Tier 2 | `ATTESTED_STATE` | `REPO_AND_HAIRCUT`, `MARGIN_LIQUIDATION_THRESHOLD`, `SETTLEMENT_CLEARING_STATE`, `INDEX_REBALANCE`, `ONCHAIN_AAVE_STATE`, `CHAINLINK_ATTESTATION_POR`, `DTCC_SAME_CUSIP_TWIN`, `BUIDL_TOKENIZED_TREASURY_STATE` | Cryptographic, protocol, custodian, or clearinghouse state; governs eligibility, solvency, and liens. |
| Tier 3 | `ISSUER_REPORTED` | `CORPORATE_ACTION_COUPON`, `EARNINGS_FILING` | Statutory filings, official NAVs, dividends, coupons, and corporate action notices. |
| Tier 4 | `DERIVED` | `TREASURY_YIELD_CURVE`, `NAV_PREMIUM_DISCOUNT`, `CREDIT_SPREAD`, `FUTURES_BASIS`, `OPTIONS_IV_SURFACE`, `LIQUIDITY_FUNDING_RATE` | Deterministic math over Tiers 1–3; **fail-closed** unless linked via `[:COMPUTED_FROM]` edges to committed Tier 1–3 nodes. |
| Tier 5 | `CROWD_SENTIMENT` | `POLYMARKET_CROWD_SENTIMENT` | Quarantined prediction-market probability; bounded solely to capped Polymarket CLOB execution (`<= $5,000` single market) and blocked from justifying non-Polymarket capital moves. |

---

## Verified Rail Specifications & On-Error / Fallback Rules

### Chainlink Data Feeds, Proof of Reserve (PoR) & CRE
- **Verified Inputs:**
  - `AggregatorV3Interface.latestRoundData()` returning `roundId`, `answer`, `startedAt`, `updatedAt`, and `answeredInRound`.
  - Chainlink Proof of Reserve feeds attesting 1:1 custody backing (`por_verified_qty >= lot_quantity`) and active encumbrance/lien count (`active_lien_count`).
  - Chainlink CCIP / Runtime Environment (CRE) cross-rail eligibility and custody attestations.
- **Validation Conditions:** `answer > 0`, `answeredInRound >= roundId`, `now_utc - updatedAt <= 120s`, `eligibility_verified == true`.
- **On-Error / Fallback:**
  - If feed age exceeds `120s`, `answer <= 0`, or L2 sequencer uptime feed reports downtime: reject execution staging (`StaleAttestationError`), keep existing graph state intact, and fall back to `OBSERVE_ONLY` alert for the human principal.
  - If PoR reports `por_verified_qty < lot_quantity` or `active_lien_count > 0` on an expected unencumbered lot: fail closed (`DoublePledgeError` / `StaleAttestationError`), block collateral posting or Aave borrowing, and alert the principal immediately.
  - Never substitute an unattested price, cached stale quote, or LLM estimate when a Chainlink feed fails.

### DTCC Same-CUSIP Tokenized Securities & Proposed GSA Collateral Pilot
- **Verified Infrastructure & Pilot Inputs:**
  - DTCC Tokenization Service 1:1 DTC-backed tokenized entitlements sharing the same CUSIP across DTC-registered wallets.
  - DTCC clearing and settlement reference feeds (T+1/T+0 finality, CNS netting, ISO 20022 corporate actions, Smart NAV / Collateral AppChain state).
  - Proposed GSA One-Twin-Per-Position binding (`collateral_twin.py`): unique `(custodian_id, control_account_id, lot_id)` bound to `cusip`, `pledgor_uei`, and `lien_priority` (`0` = `UNENCUMBERED`, `1` = `LOCKED_GSA_LIEN_1`).
  - Tenor haircut schedule aligned with repo markets: U.S. T-Bills `<= 1 yr` (`2.0%` base / `+1.0%` stress), Notes `1–5 yrs` (`3.5%` / `+1.5%`), Notes `5–10 yrs` (`5.5%` / `+2.0%`), Bonds `> 10 yrs` (`8.5%` / `+2.5%`).
  - Margin floors: `>= 103%` haircutted initial coverage, `< 100.5%` warning, `< 100%` margin call (24-hour cure window).
- **Four-Layer Double-Pledge Prevention:** DTC custody control-account lock + smart-contract transfer-hook lock + Chainlink PoR `active_lien_count` check + Neo4j Gate B2 uniqueness constraint and `validate_no_double_pledge_edge`.
- **On-Error / Fallback:**
  - If any of the four double-pledge checks detects an active lien: fail closed with `DoublePledgeError`, refuse Aave or secondary-contract posting, and write an audit log entry without mutating the locked twin.
  - If an atomic Delivery-versus-Release (DvR) CUSIP substitution fails mid-flight (replacement lot stale, under-covered, or authorization declined): abort before unlocking the outgoing lot so zero uncollateralized coverage gap ever occurs, and escalate to `E3-LIVE`.
  - If settlement finality or DTCC custody feed is unreachable: retry up to three times with exponential backoff; on persistent failure mark `dtcc_collateral_rail` as `DEGRADED`, halt new pledges/substitutions, and alert the principal.

### Polymarket Gamma, CLOB & Polygon CTF (Tier 5 — Bounded)
- **Verified Inputs:**
  - Gamma API market metadata (`conditionId`, `questionId`, resolution rules, market end date, liquidity, volume).
  - CLOB API (`clob.polymarket.com`) L2 orderbook bids/asks, midpoint, spread, depth, and signed EIP-712 limit order execution.
  - Polygon CTF (ERC-1155 YES/NO outcome tokens) and UMA Optimistic Oracle resolution/dispute state.
- **Hard Guardrails:** Epistemic Tier 5 (`CROWD_SENTIMENT`); single-market notional cap `<= $5,000`; max slippage `<= 50 bps`; blocked by `RiskEngine` from serving as sole justification for Treasury, BUIDL, Aave, or TradFi trades.
- **On-Error / Fallback:**
  - If CLOB API returns HTTP 429/5xx or timeout: apply bounded exponential backoff (max 3 retries); on persistent failure mark `polymarket` adapter `DEGRADED`, cancel staging, and fall back to read-only observation.
  - If orderbook spread exceeds `max_slippage_bps` or depth cannot fill the limit size: reject market-taking execution and fall back to staging a passive limit proposal or aborting.
  - If UMA Optimistic Oracle shows an active dispute or ambiguous resolution state on `conditionId`: freeze all new staging on that market immediately and notify the principal.

### Aave v3 & BlackRock BUIDL / Tokenized Treasuries
- **Verified Inputs:**
  - Aave v3 (`Pool`, `UiPoolDataProvider`): reserve utilization, variable borrow APY, LTV, liquidation threshold, current and projected post-trade Health Factor (`>= 1.75` hard floor). Accepts strictly Lane B unencumbered collateral (`UNENCUMBERED` / `LIEN_NONE`).
  - BlackRock BUIDL / Tokenized Treasuries: Securitize ERC-20 whitelist verification, daily NAV/yield accrual (`$1.00` par / rebate accrual), Circle USDC instant redemption pool balance.
- **On-Error / Fallback:**
  - If projected Aave Health Factor falls below `1.75` or RPC block finality lags: reject borrow/withdrawal staging (`CollateralCoverageError`), alert principal, and allow only defensive `REPAY` / `SUPPLY_COLLATERAL` actions (under `E3-LIVE` or signed `E3-MANDATE`).
  - If BUIDL wallet is not whitelisted or USDC instant redemption pool liquidity is below requested redemption size: abort instant redemption, fall back to standard T+1 settlement preview or hold, and escalate to `E3-LIVE`.

---

## Gate B2 (PC-001 Fail-Closed) & Embeddings Boundary

- **Allowed Predicates Only:** `OBSERVES`, `ATTESTED_BY`, `SUPERSEDES`, `REFERENCES_INSTRUMENT`, `COMPUTED_FROM`, `ISSUED_BY`, `CLEARED_AT`, `TWIN_OF`, `CO_OCCURS_WITH`, `SOURCED_FROM`, `SOLICITS`, `AWARDED_TO`, `MODIFIES`, `HOLDS_SCHEDULE`, `REGISTERED_AS`, `CERTIFIED_AS`, `TEAMS_WITH`, `SUPPLIES_COMPONENT`, `REQUIRES_CERT`, `INVOICED_AGAINST`, `PRICED_BENCHMARK_OF`, `HELD_IN_ACCOUNT`, `ENCUMBERED_BY`, `PLEDGED_TO_CONTRACT`, `SUBSTITUTES_FOR`, `RELEASED_FROM`, `FINANCED_BY`, `DELEGATED_BY`, `AUTHORIZES_SCOPE`, `BOUNDED_BY`, `PROPOSED_FROM`, `APPROVED_BY_E3`, `EXECUTED_UNDER_MANDATE`, `REVOKED_BY`, `HALTED_BY`, `EXECUTED_AS`.
- **Forbidden Causal Predicates:** `CAUSES`, `DRIVES`, `TRIGGERS`, `LEADS_TO`, `IMPACTS`, `FORCES`, `PROVES`, `INDUCES`, `BECAUSE_OF`, `PREDICTS_CAUSALLY`, `MOVES`, `GUARANTEES`, `WINS`, `DISQUALIFIES`.
- **Immutable Provenance:** Every committed node carries `content_sha256` and UTC timestamps; state updates chain via `[:SUPERSEDES]`. Destructive Cypher (`DELETE`, `DETACH DELETE`, `REMOVE`, `DROP`) is rejected fail-closed.
- **Embeddings (`RETRIEVAL_ONLY`):** `signal_embedding_idx` returns candidate node IDs for human or deterministic lookup only; embeddings never write edges, score eligibility, compute prices, or authorize execution.
- **On-Error / Fallback:**
  - On `PC001ViolationError` or `GateB2RejectedError`: abort the Neo4j transaction immediately, emit a structured violation log, and never coerce or strip a causal edge silently.
  - If Neo4j is temporarily unreachable: buffer the hashed raw signal locally without advancing state, halt trade/pledge staging, and retry read/write health checks until connection restores.
  - If the vector index is unavailable: fall back to deterministic Neo4j property lookups (`cusip`, `instrument_id`, `uei`, `naics`, `sin`) with zero interruption to risk or compliance checks.

---

## Gate E1–E4 Execution & Authorization Rules

- **Gate E1 (Risk & Epistemic Limits):** Validates `max_single_trade_usd` (`$25,000`), `max_daily_notional_usd` (`$100,000`), `max_slippage_bps` (`50`), `min_aave_health_factor` (`1.75`), `max_oracle_age_seconds` (`120`), `max_polymarket_single_market_usd` (`$5,000`), and Tier 5 `CROWD_SENTIMENT` quarantine.
- **Gate E2 & E4 (Kill Switch & Venue Pre-Flight):** Synchronously asserts `KILL_SWITCH_STATE == ARMED_READY` both before staging and immediately before signing/broadcast.
- **Gate E3 (`E3-LIVE` & `E3-MANDATE` — Zero Regex):**
  - `E3-LIVE` verifies canonical HMAC-SHA256 signature over `proposal_hash`, `principal_id`, single-use `nonce`, and unexpired `expires_at`. Permanently mandatory for `CREATE_MANDATE`, `MODIFY_MANDATE`, `INITIAL_GSA_PLEDGE`, `SUBMIT_GSA_BID`, `ADD_CUSTODY_ACCOUNT`, and `RESET_KILL_SWITCH`.
  - `E3-MANDATE` executes routine/defensive actions strictly within signed principal scope, per-action and cumulative caps, slippage/Health Factor bounds, lot-state constraints, cooldown, and duration.
- **On-Error / Fallback:**
  - If any `E3-MANDATE` check fails (cap breached, mandate expired, revoked, wrong lot state, cooldown active, or action in `NEVER_PREAUTHORIZED_ACTIONS`): raise `EscalateToE3LiveError`, abort automatic execution, and route the exact hashed proposal into the `E3-LIVE` principal approval queue.
  - If `GateE3RejectedError` triggers (tampered hash, invalid signature, expired proposal, or replayed nonce): reject hard, do not retry, and log a security audit event.
  - If Kill Switch trips mid-workflow: halt synchronously, invoke `cancel_all_open_orders()` on affected adapters, invalidate pending proposals, and require a signed principal `RESET_KILL_SWITCH` instruction before resuming.