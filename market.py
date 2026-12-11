from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
import json
from typing import Any, Protocol

from gates.gate_b2 import ALLOWED_PREDICATES, GateB2Validator, PC001ViolationError, sha256_canonical
from gates.gate_e3 import (
    E3ApprovalToken,
    ExecutionMode,
    ExecutionReceipt,
    GateE3Controller,
    KillSwitchController,
    RiskLimits,
)


class EpistemicClass(str, Enum):
    TRADED_FACT = "TRADED_FACT"
    ATTESTED_STATE = "ATTESTED_STATE"
    ISSUER_REPORTED = "ISSUER_REPORTED"
    DERIVED = "DERIVED"
    CROWD_SENTIMENT = "CROWD_SENTIMENT"


class SignalType(str, Enum):
    # Tier 1: TRADED_FACT
    TRADED_PRICE_VOLUME = "TRADED_PRICE_VOLUME"
    ORDERBOOK_DEPTH_SPREAD = "ORDERBOOK_DEPTH_SPREAD"
    QUOTES_AND_EXECUTIONS = "QUOTES_AND_EXECUTIONS"
    AUCTION_RESULT = "AUCTION_RESULT"
    FX_SPOT_FORWARD = "FX_SPOT_FORWARD"
    COMMODITY_MARKET = "COMMODITY_MARKET"
    # Tier 2: ATTESTED_STATE
    REPO_AND_HAIRCUT = "REPO_AND_HAIRCUT"
    MARGIN_LIQUIDATION_THRESHOLD = "MARGIN_LIQUIDATION_THRESHOLD"
    SETTLEMENT_CLEARING_STATE = "SETTLEMENT_CLEARING_STATE"
    INDEX_REBALANCE = "INDEX_REBALANCE"
    ONCHAIN_AAVE_STATE = "ONCHAIN_AAVE_STATE"
    CHAINLINK_ATTESTATION_POR = "CHAINLINK_ATTESTATION_POR"
    DTCC_SAME_CUSIP_TWIN = "DTCC_SAME_CUSIP_TWIN"
    BUIDL_TOKENIZED_TREASURY_STATE = "BUIDL_TOKENIZED_TREASURY_STATE"
    # Tier 3: ISSUER_REPORTED
    CORPORATE_ACTION_COUPON = "CORPORATE_ACTION_COUPON"
    EARNINGS_FILING = "EARNINGS_FILING"
    # Tier 4: DERIVED (requires COMPUTED_FROM edges to committed Tier 1-3 signals)
    TREASURY_YIELD_CURVE = "TREASURY_YIELD_CURVE"
    NAV_PREMIUM_DISCOUNT = "NAV_PREMIUM_DISCOUNT"
    CREDIT_SPREAD = "CREDIT_SPREAD"
    FUTURES_BASIS = "FUTURES_BASIS"
    OPTIONS_IV_SURFACE = "OPTIONS_IV_SURFACE"
    LIQUIDITY_FUNDING_RATE = "LIQUIDITY_FUNDING_RATE"
    # Tier 5: CROWD_SENTIMENT (quarantined)
    POLYMARKET_CROWD_SENTIMENT = "POLYMARKET_CROWD_SENTIMENT"


SIGNAL_EPISTEMIC_REGISTRY: dict[SignalType, EpistemicClass] = {
    SignalType.TRADED_PRICE_VOLUME: EpistemicClass.TRADED_FACT,
    SignalType.ORDERBOOK_DEPTH_SPREAD: EpistemicClass.TRADED_FACT,
    SignalType.QUOTES_AND_EXECUTIONS: EpistemicClass.TRADED_FACT,
    SignalType.AUCTION_RESULT: EpistemicClass.TRADED_FACT,
    SignalType.FX_SPOT_FORWARD: EpistemicClass.TRADED_FACT,
    SignalType.COMMODITY_MARKET: EpistemicClass.TRADED_FACT,
    SignalType.REPO_AND_HAIRCUT: EpistemicClass.ATTESTED_STATE,
    SignalType.MARGIN_LIQUIDATION_THRESHOLD: EpistemicClass.ATTESTED_STATE,
    SignalType.SETTLEMENT_CLEARING_STATE: EpistemicClass.ATTESTED_STATE,
    SignalType.INDEX_REBALANCE: EpistemicClass.ATTESTED_STATE,
    SignalType.ONCHAIN_AAVE_STATE: EpistemicClass.ATTESTED_STATE,
    SignalType.CHAINLINK_ATTESTATION_POR: EpistemicClass.ATTESTED_STATE,
    SignalType.DTCC_SAME_CUSIP_TWIN: EpistemicClass.ATTESTED_STATE,
    SignalType.BUIDL_TOKENIZED_TREASURY_STATE: EpistemicClass.ATTESTED_STATE,
    SignalType.CORPORATE_ACTION_COUPON: EpistemicClass.ISSUER_REPORTED,
    SignalType.EARNINGS_FILING: EpistemicClass.ISSUER_REPORTED,
    SignalType.TREASURY_YIELD_CURVE: EpistemicClass.DERIVED,
    SignalType.NAV_PREMIUM_DISCOUNT: EpistemicClass.DERIVED,
    SignalType.CREDIT_SPREAD: EpistemicClass.DERIVED,
    SignalType.FUTURES_BASIS: EpistemicClass.DERIVED,
    SignalType.OPTIONS_IV_SURFACE: EpistemicClass.DERIVED,
    SignalType.LIQUIDITY_FUNDING_RATE: EpistemicClass.DERIVED,
    SignalType.POLYMARKET_CROWD_SENTIMENT: EpistemicClass.CROWD_SENTIMENT,
}


class Venue(str, Enum):
    TREASURY_BROKER = "treasury_broker"
    PRIME_EQUITY_CREDIT = "prime_equity_credit"
    FUTURES_OPTIONS_FCM = "futures_options_fcm"
    FX_DEALER = "fx_dealer"
    DTCC_COLLATERAL_RAIL = "dtcc_collateral_rail"
    BUIDL = "buidl"
    TOKENIZED_TREASURY = "tokenized_treasury"
    AAVE = "aave"
    CHAINLINK = "chainlink"
    POLYMARKET = "polymarket"


class TradeSide(str, Enum):
    BUY = "BUY"
    SELL = "SELL"
    SUPPLY_COLLATERAL = "SUPPLY_COLLATERAL"
    WITHDRAW_COLLATERAL = "WITHDRAW_COLLATERAL"
    BORROW = "BORROW"
    REPAY = "REPAY"
    REDEEM = "REDEEM"


@dataclass(frozen=True)
class OracleAttestation:
    provider: str
    feed_address: str
    round_id: str
    answered_at: datetime
    proof_hash: str
    verifier_type: str


@dataclass(frozen=True)
class MarketSignal:
    signal_id: str
    venue: Venue
    instrument_id: str
    signal_type: SignalType
    value: dict[str, Any]
    provenance: str
    observed_at: datetime
    ingested_at: datetime
    oracle_attestation: OracleAttestation
    confidence: float
    supersedes_signal_id: str | None = None
    computed_from_signal_ids: tuple[str, ...] = field(default_factory=tuple)
    twin_instrument_id: str | None = None

    @property
    def epistemic_class(self) -> EpistemicClass:
        return SIGNAL_EPISTEMIC_REGISTRY[self.signal_type]

    def content_sha256(self) -> str:
        return sha256_canonical(self)


@dataclass(frozen=True)
class TradeProposal:
    proposal_id: str
    venue: Venue
    instrument_id: str
    side: TradeSide
    notional_usd: float
    quantity: float
    limit_price: float
    max_slippage_bps: int
    supporting_signal_ids: tuple[str, ...]
    aave_projected_health_factor: float | None
    created_at: datetime
    expires_at: datetime
    lot_state: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def proposal_hash(self) -> str:
        canonical = {
            "proposal_id": self.proposal_id,
            "venue": self.venue.value,
            "instrument_id": self.instrument_id,
            "side": self.side.value,
            "notional_usd": round(self.notional_usd, 6),
            "quantity": round(self.quantity, 8),
            "limit_price": round(self.limit_price, 8),
            "max_slippage_bps": self.max_slippage_bps,
            "supporting_signal_ids": list(self.supporting_signal_ids),
            "lot_state": self.lot_state,
            "expires_at": self.expires_at.isoformat(),
        }
        return sha256_canonical(canonical)


class VenueAdapter(Protocol):
    venue: Venue

    def fetch_attested_signal(self, instrument_id: str) -> MarketSignal: ...
    def preflight_check(self, proposal: TradeProposal) -> dict[str, Any]: ...
    def submit_authorized_order(self, proposal: TradeProposal, receipt: ExecutionReceipt) -> dict[str, Any]: ...
    def cancel_all_open_orders(self) -> None: ...


class RiskEngine:
    """Gate E1 deterministic limit, freshness, and epistemic quarantine engine."""

    def __init__(self, limits: RiskLimits) -> None:
        self.limits = limits
        self._daily_used_usd: float = 0.0

    def validate(self, proposal: TradeProposal, supporting_signals: list[MarketSignal]) -> None:
        if proposal.notional_usd <= 0:
            raise ValueError("Trade notional_usd must be positive")
        if proposal.notional_usd > self.limits.max_single_trade_usd:
            raise ValueError("Exceeds max_single_trade_usd")
        if self._daily_used_usd + proposal.notional_usd > self.limits.max_daily_notional_usd:
            raise ValueError("Exceeds max_daily_notional_usd")
        if proposal.max_slippage_bps > self.limits.max_slippage_bps:
            raise ValueError("Exceeds max_slippage_bps")
        if not supporting_signals:
            raise ValueError("TradeProposal requires at least one committed :MarketSignal")

        now = datetime.now(timezone.utc)
        for sig in supporting_signals:
            age_sec = (now - sig.oracle_attestation.answered_at).total_seconds()
            if age_sec > self.limits.max_oracle_age_seconds:
                raise ValueError(f"Supporting signal {sig.signal_id} attestation stale ({age_sec:.1f}s)")

        epistemic_classes = {s.epistemic_class for s in supporting_signals}
        if proposal.venue != Venue.POLYMARKET and epistemic_classes == {EpistemicClass.CROWD_SENTIMENT}:
            raise ValueError(
                "Epistemic Gate Rejected: CROWD_SENTIMENT alone cannot support non-Polymarket execution"
            )

        if proposal.venue == Venue.AAVE:
            if (
                proposal.aave_projected_health_factor is None
                or proposal.aave_projected_health_factor < self.limits.min_aave_health_factor
            ):
                raise ValueError("Violates Aave minimum Health Factor floor")

        if proposal.venue == Venue.POLYMARKET and proposal.notional_usd > self.limits.max_polymarket_single_market_usd:
            raise ValueError("Exceeds Polymarket single-market exposure cap")

    def record_fill(self, notional_usd: float) -> None:
        self._daily_used_usd += notional_usd


class GraphIntelligenceStore:
    """Append-only Neo4j intelligence writer gated by Gate B2; embeddings strictly RETRIEVAL_ONLY."""

    def __init__(self, neo4j_driver: Any, gate_b2: GateB2Validator) -> None:
        self._driver = neo4j_driver
        self._gate_b2 = gate_b2

    def commit_signal(
        self,
        signal: MarketSignal,
        extra_edges: list[tuple[str, str, str]] | None = None,
    ) -> str:
        extra_edges = extra_edges or []
        content_hash = self._gate_b2.validate_signal_write(signal=signal, extra_edges=extra_edges)

        cypher = """
        MERGE (i:Instrument {instrument_id: $instrument_id})
        ON CREATE SET i.venue = $venue
        CREATE (a:OracleAttestation {
            provider: $att_provider,
            feed_address: $att_feed_address,
            round_id: $att_round_id,
            answered_at: datetime($att_answered_at),
            proof_hash: $att_proof_hash,
            verifier_type: $att_verifier_type
        })
        CREATE (s:MarketSignal {
            signal_id: $signal_id,
            venue: $venue,
            instrument_id: $instrument_id,
            signal_type: $signal_type,
            epistemic_class: $epistemic_class,
            value_json: $value_json,
            provenance: $provenance,
            observed_at: datetime($observed_at),
            ingested_at: datetime($ingested_at),
            oracle_attestation_hash: $att_proof_hash,
            confidence: $confidence,
            content_sha256: $content_sha256,
            pc001_verified: true
        })
        CREATE (s)-[:REFERENCES_INSTRUMENT]->(i)
        CREATE (s)-[:ATTESTED_BY]->(a)
        WITH s
        OPTIONAL MATCH (prev:MarketSignal {signal_id: $supersedes_signal_id})
        FOREACH (_ IN CASE WHEN prev IS NOT NULL THEN [1] ELSE [] END |
            CREATE (s)-[:SUPERSEDES]->(prev)
        )
        WITH s
        UNWIND $computed_from_ids AS upstream_id
        MATCH (u:MarketSignal {signal_id: upstream_id})
        CREATE (s)-[:COMPUTED_FROM]->(u)
        RETURN s.signal_id AS signal_id
        """
        self._gate_b2.assert_no_destructive_cypher(cypher)
        params = {
            "signal_id": signal.signal_id,
            "venue": signal.venue.value,
            "instrument_id": signal.instrument_id,
            "signal_type": signal.signal_type.value,
            "epistemic_class": signal.epistemic_class.value,
            "value_json": json.dumps(signal.value, sort_keys=True),
            "provenance": signal.provenance,
            "observed_at": signal.observed_at.isoformat(),
            "ingested_at": signal.ingested_at.isoformat(),
            "confidence": signal.confidence,
            "content_sha256": content_hash,
            "supersedes_signal_id": signal.supersedes_signal_id,
            "computed_from_ids": list(signal.computed_from_signal_ids),
            "att_provider": signal.oracle_attestation.provider,
            "att_feed_address": signal.oracle_attestation.feed_address,
            "att_round_id": signal.oracle_attestation.round_id,
            "att_answered_at": signal.oracle_attestation.answered_at.isoformat(),
            "att_proof_hash": signal.oracle_attestation.proof_hash,
            "att_verifier_type": signal.oracle_attestation.verifier_type,
        }
        with self._driver.session() as session:
            session.execute_write(lambda tx: tx.run(cypher, **params).consume())
            for src_id, rel_type, dst_id in extra_edges:
                normalized = rel_type.strip().upper()
                if normalized not in ALLOWED_PREDICATES:
                    raise PC001ViolationError(f"Blocked non-allowlisted predicate: {normalized}")
                session.execute_write(
                    lambda tx, r=normalized, s=src_id, d=dst_id: tx.run(
                        f"MATCH (a:MarketSignal {{signal_id: $s}}), (b:MarketSignal {{signal_id: $d}}) "
                        f"CREATE (a)-[:{r}]->(b)",
                        s=s,
                        d=d,
                    ).consume()
                )
        return content_hash

    def retrieve_candidate_signal_ids_by_embedding(self, query_embedding: list[float], top_k: int = 10) -> list[str]:
        """RETRIEVAL_ONLY: Returns candidate signal IDs only. Never writes graph or authorizes execution."""
        cypher = """
        CALL db.index.vector.queryNodes('signal_embedding_idx', $top_k, $embedding)
        YIELD node
        RETURN node.signal_id AS signal_id
        """
        with self._driver.session() as session:
            return session.execute_read(
                lambda tx: [r["signal_id"] for r in tx.run(cypher, top_k=top_k, embedding=query_embedding)]
            )


class MarketExecutionOrchestrator:
    """Authorized human stand-in execution orchestrator (Gate B2 + Gates E1-E4)."""

    def __init__(
        self,
        mode: ExecutionMode,
        graph_store: GraphIntelligenceStore,
        adapters: dict[Venue, VenueAdapter],
        risk_engine: RiskEngine,
        kill_switch: KillSwitchController,
        gate_e3: GateE3Controller,
    ) -> None:
        self.mode = mode
        self.graph_store = graph_store
        self.adapters = adapters
        self.risk_engine = risk_engine
        self.kill_switch = kill_switch
        self.gate_e3 = gate_e3

    def ingest_to_graph(self, venue: Venue, instrument_id: str) -> MarketSignal:
        signal = self.adapters[venue].fetch_attested_signal(instrument_id)
        self.graph_store.commit_signal(signal)
        return signal

    def stage_trade_proposal(
        self,
        proposal: TradeProposal,
        supporting_signals: list[MarketSignal],
    ) -> dict[str, Any]:
        if self.mode != ExecutionMode.PROPOSE_AND_GATE_E3:
            raise PermissionError(f"Execution staging blocked under mode={self.mode.value}")
        self.kill_switch.assert_armed(proposal.venue.value)
        self.risk_engine.validate(proposal, supporting_signals)
        preflight = self.adapters[proposal.venue].preflight_check(proposal)
        registration = self.gate_e3.register_pending_proposal(
            proposal_id=proposal.proposal_id,
            proposal_hash=proposal.proposal_hash(),
            expires_at=proposal.expires_at,
        )
        registration["preflight"] = preflight
        return registration

    def execute_live_approved(
        self,
        proposal: TradeProposal,
        supporting_signals: list[MarketSignal],
        token: E3ApprovalToken,
    ) -> tuple[ExecutionReceipt, dict[str, Any]]:
        receipt = self.gate_e3.authorize_live(
            proposal_id=proposal.proposal_id,
            proposal_hash=proposal.proposal_hash(),
            venue=proposal.venue.value,
            action_type=proposal.side.value,
            notional_usd=proposal.notional_usd,
            token=token,
        )
        self.kill_switch.assert_armed(proposal.venue.value)
        self.risk_engine.validate(proposal, supporting_signals)
        venue_resp = self.adapters[proposal.venue].submit_authorized_order(proposal, receipt)
        self.risk_engine.record_fill(proposal.notional_usd)
        return receipt, venue_resp

    def execute_within_mandate(
        self,
        proposal: TradeProposal,
        supporting_signals: list[MarketSignal],
        mandate_id: str,
    ) -> tuple[ExecutionReceipt, dict[str, Any]]:
        self.kill_switch.assert_armed(proposal.venue.value)
        self.risk_engine.validate(proposal, supporting_signals)
        receipt = self.gate_e3.authorize_under_mandate(
            proposal_hash=proposal.proposal_hash(),
            venue=proposal.venue.value,
            action_type=proposal.side.value,
            notional_usd=proposal.notional_usd,
            slippage_bps=proposal.max_slippage_bps,
            mandate_id=mandate_id,
            health_factor=proposal.aave_projected_health_factor,
            lot_state=proposal.lot_state,
        )
        self.kill_switch.assert_armed(proposal.venue.value)
        venue_resp = self.adapters[proposal.venue].submit_authorized_order(proposal, receipt)
        self.risk_engine.record_fill(proposal.notional_usd)
        return receipt, venue_resp

    def trip_kill_switch(self, reason: str, venue: Venue | None = None) -> None:
        self.kill_switch.trip(reason=reason, venue=venue.value if venue else None)
        targets = [self.adapters[venue]] if venue else list(self.adapters.values())
        for adapter in targets:
            adapter.cancel_all_open_orders()
