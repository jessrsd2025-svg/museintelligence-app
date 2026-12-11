from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
import hashlib
import hmac
from typing import Any
import uuid

from gates.gate_b2 import sha256_canonical


class ExecutionMode(str, Enum):
    OBSERVE_ONLY = "OBSERVE_ONLY"
    PROPOSE_AND_GATE_E3 = "PROPOSE_AND_GATE_E3"
    HALTED_KILL_SWITCH = "HALTED_KILL_SWITCH"


class AuthTrack(str, Enum):
    E3_LIVE = "E3_LIVE"
    E3_MANDATE = "E3_MANDATE"


class GateE3RejectedError(PermissionError):
    """Hard failure on invalid, tampered, expired, or replayed Gate E3 authorization."""


class EscalateToE3LiveError(PermissionError):
    """Fail-closed escalation raised when E3-MANDATE bounds do not cover an action."""


NEVER_PREAUTHORIZED_ACTIONS: frozenset[str] = frozenset(
    {
        "CREATE_MANDATE",
        "MODIFY_MANDATE",
        "INITIAL_GSA_PLEDGE",
        "SUBMIT_GSA_BID",
        "ADD_CUSTODY_ACCOUNT",
        "RESET_KILL_SWITCH",
    }
)


@dataclass(frozen=True)
class RiskLimits:
    max_single_trade_usd: float = 25_000.0
    max_daily_notional_usd: float = 100_000.0
    max_slippage_bps: int = 50
    min_aave_health_factor: float = 1.75
    max_oracle_age_seconds: int = 120
    max_polymarket_single_market_usd: float = 5_000.0


@dataclass(frozen=True)
class PreAuthorizedBound:
    bound_id: str
    action_type: str
    venue: str
    max_single_usd: float
    max_cumulative_usd: float
    max_slippage_bps: int
    min_health_factor: float | None = None
    cooldown_seconds: int = 60
    allowed_lot_state: str | None = None  # e.g., "UNENCUMBERED" for Aave working capital


@dataclass(frozen=True)
class AuthorizationMandate:
    mandate_id: str
    principal_id: str
    bounds: tuple[PreAuthorizedBound, ...]
    effective_at: datetime
    expires_at: datetime
    signature: str
    content_sha256: str = ""

    def canonical_message(self) -> str:
        body = {
            "mandate_id": self.mandate_id,
            "principal_id": self.principal_id,
            "bounds": [
                {
                    "bound_id": b.bound_id,
                    "action_type": b.action_type,
                    "venue": b.venue,
                    "max_single_usd": round(b.max_single_usd, 6),
                    "max_cumulative_usd": round(b.max_cumulative_usd, 6),
                    "max_slippage_bps": b.max_slippage_bps,
                    "min_health_factor": b.min_health_factor,
                    "cooldown_seconds": b.cooldown_seconds,
                    "allowed_lot_state": b.allowed_lot_state,
                }
                for b in self.bounds
            ],
            "effective_at": self.effective_at.isoformat(),
            "expires_at": self.expires_at.isoformat(),
        }
        return sha256_canonical(body)


@dataclass(frozen=True)
class E3ApprovalToken:
    approval_id: str
    principal_id: str
    proposal_hash: str
    nonce: str
    approved_at: datetime
    signature: str


@dataclass(frozen=True)
class ExecutionReceipt:
    receipt_id: str
    proposal_hash: str
    auth_track: AuthTrack
    principal_id: str
    mandate_id: str | None
    approval_id: str | None
    venue: str
    action_type: str
    notional_usd: float
    executed_at: datetime
    content_sha256: str


def sign_hmac(secret_key: str, message: str) -> str:
    return hmac.new(secret_key.encode("utf-8"), message.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_hmac(secret_key: str, message: str, provided_signature: str) -> bool:
    expected = sign_hmac(secret_key, message)
    return hmac.compare_digest(expected, provided_signature)


class KillSwitchController:
    """Synchronous global and per-venue hard circuit breaker."""

    def __init__(self, authorized_principal: str = "jesse") -> None:
        self._authorized_principal = authorized_principal
        self._global_tripped: bool = False
        self._tripped_venues: set[str] = set()
        self.last_reason: str | None = None

    def trip(self, reason: str, venue: str | None = None) -> None:
        self.last_reason = reason
        if venue is None:
            self._global_tripped = True
        else:
            self._tripped_venues.add(venue)

    def reset(self, principal_id: str, reset_signature: str, secret_key: str, nonce: str) -> None:
        if principal_id != self._authorized_principal:
            raise GateE3RejectedError("Only the authorized principal may reset the kill switch")
        msg = f"RESET_KILL_SWITCH|{principal_id}|{nonce}"
        if not verify_hmac(secret_key, msg, reset_signature):
            raise GateE3RejectedError("Invalid principal signature for kill-switch reset")
        self._global_tripped = False
        self._tripped_venues.clear()
        self.last_reason = None

    def assert_armed(self, venue: str) -> None:
        if self._global_tripped:
            raise RuntimeError(f"KILL_SWITCH_GLOBAL_TRIPPED: {self.last_reason}")
        if venue in self._tripped_venues:
            raise RuntimeError(f"KILL_SWITCH_VENUE_TRIPPED ({venue}): {self.last_reason}")


class GateE3Controller:
    """
    Zero-regex Two-Track Gate E3 enforcement:
      - E3-LIVE: Exact canonical proposal_hash + nonce + TTL + principal HMAC signature.
      - E3-MANDATE: Pre-authorized bounds signed by principal; fails closed to E3-LIVE on any breach.
    """

    def __init__(self, secret_key: str, authorized_principal: str = "jesse") -> None:
        if len(secret_key) < 16:
            raise ValueError("Gate E3 secret_key must be at least 16 characters")
        self._secret_key = secret_key
        self._authorized_principal = authorized_principal
        self._pending: dict[str, tuple[str, datetime]] = {}
        self._used_nonces: set[str] = set()
        self._mandates: dict[str, AuthorizationMandate] = {}
        self._revoked_mandates: dict[str, str] = {}
        self._bound_cumulative_used: dict[str, float] = {}
        self._bound_last_executed_at: dict[str, datetime] = {}
        self.receipts: list[ExecutionReceipt] = []

    def register_pending_proposal(self, proposal_id: str, proposal_hash: str, expires_at: datetime) -> dict[str, Any]:
        if expires_at.tzinfo is None:
            raise ValueError("expires_at must be timezone-aware UTC")
        self._pending[proposal_id] = (proposal_hash, expires_at)
        return {
            "status": "AWAITING_GATE_E3_PRINCIPAL_APPROVAL",
            "proposal_id": proposal_id,
            "proposal_hash": proposal_hash,
            "expires_at": expires_at.isoformat(),
        }

    def register_mandate(self, mandate: AuthorizationMandate) -> str:
        if mandate.principal_id != self._authorized_principal:
            raise GateE3RejectedError("Only the authorized principal may issue an AuthorizationMandate")
        if mandate.effective_at.tzinfo is None or mandate.expires_at.tzinfo is None:
            raise GateE3RejectedError("Mandate timestamps must be timezone-aware UTC")
        if mandate.expires_at <= mandate.effective_at:
            raise GateE3RejectedError("Mandate expires_at must be strictly after effective_at")
        canonical_hash = mandate.canonical_message()
        if not verify_hmac(self._secret_key, f"MANDATE|{canonical_hash}", mandate.signature):
            raise GateE3RejectedError("Invalid principal signature on AuthorizationMandate")
        for b in mandate.bounds:
            if b.action_type.upper() in NEVER_PREAUTHORIZED_ACTIONS:
                raise GateE3RejectedError(f"Action {b.action_type} can never be pre-authorized; E3-LIVE only")
        signed_mandate = AuthorizationMandate(
            mandate_id=mandate.mandate_id,
            principal_id=mandate.principal_id,
            bounds=mandate.bounds,
            effective_at=mandate.effective_at,
            expires_at=mandate.expires_at,
            signature=mandate.signature,
            content_sha256=canonical_hash,
        )
        self._mandates[mandate.mandate_id] = signed_mandate
        return canonical_hash

    def revoke_mandate(self, mandate_id: str, principal_id: str, reason: str) -> str:
        if principal_id != self._authorized_principal:
            raise GateE3RejectedError("Only the authorized principal may revoke a mandate")
        if mandate_id not in self._mandates:
            raise GateE3RejectedError(f"Unknown mandate_id: {mandate_id}")
        self._revoked_mandates[mandate_id] = reason
        return sha256_canonical(
            {
                "event": "REVOCATION",
                "mandate_id": mandate_id,
                "principal_id": principal_id,
                "reason": reason,
                "revoked_at": datetime.now(timezone.utc).isoformat(),
            }
        )

    def authorize_live(
        self,
        proposal_id: str,
        proposal_hash: str,
        venue: str,
        action_type: str,
        notional_usd: float,
        token: E3ApprovalToken,
    ) -> ExecutionReceipt:
        now = datetime.now(timezone.utc)
        if not isinstance(token, E3ApprovalToken):
            raise GateE3RejectedError("Gate E3 requires a structured E3ApprovalToken; text/regex forbidden")
        if token.principal_id != self._authorized_principal:
            raise GateE3RejectedError(f"Unauthorized principal: {token.principal_id}")
        pending = self._pending.get(proposal_id)
        if pending is None:
            raise GateE3RejectedError(f"Proposal {proposal_id} is not registered for Gate E3")
        expected_hash, expires_at = pending
        if now > expires_at:
            raise GateE3RejectedError(f"Proposal {proposal_id} expired at {expires_at.isoformat()}")
        if not hmac.compare_digest(expected_hash, proposal_hash) or not hmac.compare_digest(
            expected_hash, token.proposal_hash
        ):
            raise GateE3RejectedError("Canonical proposal_hash mismatch")
        if not token.nonce or token.nonce in self._used_nonces:
            raise GateE3RejectedError("Missing or replayed Gate E3 nonce")
        sig_payload = f"E3_LIVE|{token.principal_id}|{token.proposal_hash}|{token.nonce}"
        if not verify_hmac(self._secret_key, sig_payload, token.signature):
            raise GateE3RejectedError("Invalid cryptographic signature on Gate E3 approval token")

        self._used_nonces.add(token.nonce)
        self._pending.pop(proposal_id, None)
        return self._record_receipt(
            proposal_hash=proposal_hash,
            auth_track=AuthTrack.E3_LIVE,
            mandate_id=None,
            approval_id=token.approval_id,
            venue=venue,
            action_type=action_type,
            notional_usd=notional_usd,
            now=now,
        )

    def authorize_under_mandate(
        self,
        proposal_hash: str,
        venue: str,
        action_type: str,
        notional_usd: float,
        slippage_bps: int,
        mandate_id: str,
        health_factor: float | None = None,
        lot_state: str | None = None,
    ) -> ExecutionReceipt:
        now = datetime.now(timezone.utc)
        action_upper = action_type.upper()
        if action_upper in NEVER_PREAUTHORIZED_ACTIONS:
            raise EscalateToE3LiveError(f"Action {action_upper} requires E3-LIVE principal approval")
        if mandate_id in self._revoked_mandates:
            raise EscalateToE3LiveError(f"Mandate {mandate_id} revoked: {self._revoked_mandates[mandate_id]}")
        mandate = self._mandates.get(mandate_id)
        if mandate is None:
            raise EscalateToE3LiveError(f"Unknown mandate {mandate_id}; escalate to E3-LIVE")
        if not (mandate.effective_at <= now < mandate.expires_at):
            raise EscalateToE3LiveError(f"Mandate {mandate_id} outside active duration; escalate to E3-LIVE")

        matching_bound = next(
            (b for b in mandate.bounds if b.venue == venue and b.action_type.upper() == action_upper),
            None,
        )
        if matching_bound is None:
            raise EscalateToE3LiveError(
                f"No pre-authorized bound for venue={venue}, action={action_upper}; escalate to E3-LIVE"
            )
        if notional_usd <= 0 or notional_usd > matching_bound.max_single_usd:
            raise EscalateToE3LiveError("Notional exceeds mandate per-action cap; escalate to E3-LIVE")
        used = self._bound_cumulative_used.get(matching_bound.bound_id, 0.0)
        if used + notional_usd > matching_bound.max_cumulative_usd:
            raise EscalateToE3LiveError("Notional exceeds mandate cumulative cap; escalate to E3-LIVE")
        if slippage_bps > matching_bound.max_slippage_bps:
            raise EscalateToE3LiveError("Slippage exceeds mandate bound; escalate to E3-LIVE")
        if matching_bound.min_health_factor is not None:
            if health_factor is None or health_factor < matching_bound.min_health_factor:
                raise EscalateToE3LiveError("Health Factor violates mandate floor; escalate to E3-LIVE")
        if matching_bound.allowed_lot_state is not None and lot_state != matching_bound.allowed_lot_state:
            raise EscalateToE3LiveError(
                f"Lot state {lot_state} != required {matching_bound.allowed_lot_state}; escalate to E3-LIVE"
            )
        last_exec = self._bound_last_executed_at.get(matching_bound.bound_id)
        if last_exec is not None and (now - last_exec).total_seconds() < matching_bound.cooldown_seconds:
            raise EscalateToE3LiveError("Mandate cooldown active; escalate to E3-LIVE")

        self._bound_cumulative_used[matching_bound.bound_id] = used + notional_usd
        self._bound_last_executed_at[matching_bound.bound_id] = now
        return self._record_receipt(
            proposal_hash=proposal_hash,
            auth_track=AuthTrack.E3_MANDATE,
            mandate_id=mandate_id,
            approval_id=None,
            venue=venue,
            action_type=action_upper,
            notional_usd=notional_usd,
            now=now,
        )

    def _record_receipt(
        self,
        proposal_hash: str,
        auth_track: AuthTrack,
        mandate_id: str | None,
        approval_id: str | None,
        venue: str,
        action_type: str,
        notional_usd: float,
        now: datetime,
    ) -> ExecutionReceipt:
        receipt_id = f"rcpt-{uuid.uuid4().hex[:16]}"
        body = {
            "receipt_id": receipt_id,
            "proposal_hash": proposal_hash,
            "auth_track": auth_track.value,
            "principal_id": self._authorized_principal,
            "mandate_id": mandate_id,
            "approval_id": approval_id,
            "venue": venue,
            "action_type": action_type,
            "notional_usd": round(notional_usd, 6),
            "executed_at": now.isoformat(),
        }
        receipt = ExecutionReceipt(
            receipt_id=receipt_id,
            proposal_hash=proposal_hash,
            auth_track=auth_track,
            principal_id=self._authorized_principal,
            mandate_id=mandate_id,
            approval_id=approval_id,
            venue=venue,
            action_type=action_type,
            notional_usd=notional_usd,
            executed_at=now,
            content_sha256=sha256_canonical(body),
        )
        self.receipts.append(receipt)
        return receipt
