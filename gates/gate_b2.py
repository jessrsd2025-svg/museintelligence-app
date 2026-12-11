from __future__ import annotations

from dataclasses import asdict, is_dataclass
from datetime import datetime, timezone
import hashlib
import json
from typing import Any


class PC001ViolationError(RuntimeError):
    """Fail-closed error raised on any causal or non-allowlisted graph predicate."""


class GateB2RejectedError(RuntimeError):
    """Raised when a Neo4j write violates APPEND_ONLY_PC001_STRICT integrity rules."""


ALLOWED_PREDICATES: frozenset[str] = frozenset(
    {
        # Observational & Market Intelligence
        "OBSERVES",
        "ATTESTED_BY",
        "SUPERSEDES",
        "REFERENCES_INSTRUMENT",
        "COMPUTED_FROM",
        "ISSUED_BY",
        "CLEARED_AT",
        "TWIN_OF",
        "CO_OCCURS_WITH",
        "SOURCED_FROM",
        # Procurement & Collateral Structure
        "SOLICITS",
        "AWARDED_TO",
        "MODIFIES",
        "HOLDS_SCHEDULE",
        "REGISTERED_AS",
        "CERTIFIED_AS",
        "TEAMS_WITH",
        "SUPPLIES_COMPONENT",
        "REQUIRES_CERT",
        "INVOICED_AGAINST",
        "PRICED_BENCHMARK_OF",
        "HELD_IN_ACCOUNT",
        "ENCUMBERED_BY",
        "PLEDGED_TO_CONTRACT",
        "SUBSTITUTES_FOR",
        "RELEASED_FROM",
        "FINANCED_BY",
        # Principal Authorization & Execution Receipts
        "DELEGATED_BY",
        "AUTHORIZES_SCOPE",
        "BOUNDED_BY",
        "PROPOSED_FROM",
        "APPROVED_BY_E3",
        "EXECUTED_UNDER_MANDATE",
        "REVOKED_BY",
        "HALTED_BY",
        "EXECUTED_AS",
    }
)

FORBIDDEN_CAUSAL_PREDICATES: frozenset[str] = frozenset(
    {
        "CAUSES",
        "DRIVES",
        "TRIGGERS",
        "LEADS_TO",
        "IMPACTS",
        "FORCES",
        "PROVES",
        "INDUCES",
        "BECAUSE_OF",
        "PREDICTS_CAUSALLY",
        "MOVES",
        "GUARANTEES",
        "WINS",
        "DISQUALIFIES",
    }
)

FORBIDDEN_CYPHER_OPS: frozenset[str] = frozenset(
    {
        "DELETE",
        "DETACH DELETE",
        "REMOVE",
        "DROP",
    }
)


def sha256_canonical(obj: Any) -> str:
    """Deterministic SHA-256 hash over dataclasses, dicts, lists, and primitives."""
    payload = asdict(obj) if is_dataclass(obj) else obj
    encoded = json.dumps(payload, sort_keys=True, default=str, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


class GateB2Validator:
    """Enforces APPEND_ONLY_PC001_STRICT across all Neo4j mutations."""

    def __init__(self, policy: str = "APPEND_ONLY_PC001_STRICT", max_clock_skew_sec: int = 300):
        if policy not in {"DENY_ALL", "APPEND_ONLY_PC001_STRICT"}:
            raise GateB2RejectedError(f"Unsupported graph mutation policy: {policy}")
        self.policy = policy
        self.max_clock_skew_sec = max_clock_skew_sec

    def _assert_write_enabled(self) -> None:
        if self.policy == "DENY_ALL":
            raise GateB2RejectedError("Graph mutation denied under policy=DENY_ALL")

    def validate_predicates(self, predicates: list[str]) -> None:
        for rel_type in predicates:
            normalized = rel_type.strip().upper()
            if normalized in FORBIDDEN_CAUSAL_PREDICATES:
                raise PC001ViolationError(f"PC-001 FAIL-CLOSED: Causal predicate forbidden: {normalized}")
            if normalized not in ALLOWED_PREDICATES:
                raise PC001ViolationError(f"PC-001 FAIL-CLOSED: Predicate not in allowlist: {normalized}")

    def validate_signal_write(
        self,
        signal: Any,
        extra_edges: list[tuple[str, str, str]] | None = None,
    ) -> str:
        self._assert_write_enabled()
        extra_edges = extra_edges or []

        if not signal.provenance or not signal.provenance.strip():
            raise GateB2RejectedError("Missing provenance URI")
        if not (0.0 <= float(signal.confidence) <= 1.0):
            raise GateB2RejectedError(f"Signal quality/confidence out of [0,1] bounds: {signal.confidence}")

        if signal.observed_at.tzinfo is None or signal.ingested_at.tzinfo is None:
            raise GateB2RejectedError("Timestamps must be timezone-aware UTC")
        now = datetime.now(timezone.utc)
        if (signal.observed_at - now).total_seconds() > self.max_clock_skew_sec:
            raise GateB2RejectedError("observed_at exceeds allowed future clock skew")

        att = signal.oracle_attestation
        if not att or not att.provider or not att.proof_hash or not att.round_id:
            raise GateB2RejectedError("Incomplete attestation (provider, round_id, proof_hash required)")

        if signal.epistemic_class.value == "DERIVED" and not signal.computed_from_signal_ids:
            raise GateB2RejectedError(
                "DERIVED signal requires non-empty computed_from_signal_ids for [:COMPUTED_FROM] lineage"
            )

        if signal.signal_type.value == "DTCC_SAME_CUSIP_TWIN" and not signal.twin_instrument_id:
            raise GateB2RejectedError("DTCC_SAME_CUSIP_TWIN requires twin_instrument_id for [:TWIN_OF] parity")

        self.validate_predicates([rel for _, rel, _ in extra_edges])
        return signal.content_sha256()

    def validate_twin_write(
        self,
        twin: Any,
        existing_lot_keys: set[tuple[str, str, str]],
        is_new_mint: bool = True,
    ) -> str:
        self._assert_write_enabled()
        required = (twin.custodian_id, twin.control_account_id, twin.lot_id, twin.cusip, twin.pledgor_uei)
        if any(not str(v).strip() for v in required):
            raise GateB2RejectedError(
                "One-Twin binding requires custodian_id, control_account_id, lot_id, cusip, and pledgor_uei"
            )
        lot_key = (twin.custodian_id, twin.control_account_id, twin.lot_id)
        if is_new_mint and lot_key in existing_lot_keys:
            raise GateB2RejectedError(f"One-Twin violation: active twin already bound to lot {lot_key}")
        return sha256_canonical(twin)

    def validate_no_double_pledge_edge(self, twin: Any, target_rel: str) -> None:
        self._assert_write_enabled()
        self.validate_predicates([target_rel])
        rel = target_rel.strip().upper()
        if twin.encumbrance_state.value == "LOCKED_GSA_LIEN_1" and rel in {
            "FINANCED_BY",
            "PLEDGED_TO_CONTRACT",
            "ENCUMBERED_BY",
        }:
            raise GateB2RejectedError(
                f"Double-pledge blocked at Gate B2: twin {twin.twin_id} is already LOCKED_GSA_LIEN_1"
            )

    def validate_receipt_write(self, receipt: Any) -> str:
        self._assert_write_enabled()
        if not receipt.content_sha256:
            raise GateB2RejectedError("ExecutionReceipt missing content_sha256")
        if receipt.auth_track.value == "E3_LIVE" and not receipt.approval_id:
            raise GateB2RejectedError("E3_LIVE receipt requires approval_id")
        if receipt.auth_track.value == "E3_MANDATE" and not receipt.mandate_id:
            raise GateB2RejectedError("E3_MANDATE receipt requires mandate_id")
        return receipt.content_sha256

    def assert_no_destructive_cypher(self, cypher_query: str) -> None:
        upper = cypher_query.upper()
        for op in FORBIDDEN_CYPHER_OPS:
            if op in upper:
                raise GateB2RejectedError(f"Destructive Cypher forbidden under APPEND_ONLY_PC001_STRICT: {op}")
