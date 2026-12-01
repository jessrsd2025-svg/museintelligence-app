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
| SRC-SKILL-SELF-2026-12-01 | skills/defi-tracker/SKILL.md (this skill) | 2026-12-01T00:00:00Z | no |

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
