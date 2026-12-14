from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import datetime, timedelta, timezone
from enum import Enum
import math
from typing import Any, Callable

from gates.gate_b2 import GateB2Validator, sha256_canonical
from gates.gate_e3 import (
    AuthTrack,
    E3ApprovalToken,
    ExecutionReceipt,
    GateE3Controller,
    KillSwitchController,
)

PILOT_SCOPE = "PROPOSED_PILOT_NOT_CURRENT_GSA_PRACTICE"

NEO4J_ONE_TWIN_CONSTRAINTS: tuple[str, ...] = (
    "CREATE CONSTRAINT one_active_twin_per_lot IF NOT EXISTS "
    "FOR (t:DTCCPositionTwin) REQUIRE (t.custodian_id, t.control_account_id, t.lot_id) IS UNIQUE",
    "CREATE CONSTRAINT one_first_priority_lien_per_lot IF NOT EXISTS "
    "FOR (l:LienRecord) REQUIRE (l.lot_id, l.lien_priority, l.status) IS UNIQUE",
)


class EncumbranceState(str, Enum):
    UNENCUMBERED = "UNENCUMBERED"
    LOCKED_GSA_LIEN_1 = "LOCKED_GSA_LIEN_1"
    SUBSTITUTED = "SUBSTITUTED"
    RELEASED = "RELEASED"


class DoublePledgeError(RuntimeError):
    """Fail-closed error raised whenever an already encumbered lot is re-pledged or posted externally."""


class StaleAttestationError(RuntimeError):
    """Raised when Chainlink valuation/PoR/eligibility attestation is stale or unverified."""


class CollateralCoverageError(ValueError):
    """Raised when haircutted collateral value fails required coverage floor."""


@dataclass(frozen=True)
class ChainlinkCollateralAttestation:
    round_id: str
    clean_price_per_unit: float
    accrued_interest_per_unit: float
    por_verified_qty: float
    active_lien_count: int
    eligibility_verified: bool
    answered_at: datetime
    proof_hash: str


@dataclass(frozen=True)
class GSAReleaseAttestation:
    twin_id: str
    gsa_contract_id: str
    receipt_hash: str
    released_at: datetime
    signer_key_id: str
    signature: str

    def canonical_message(self) -> str:
        return sha256_canonical(
            {
                "twin_id": self.twin_id,
                "gsa_contract_id": self.gsa_contract_id,
                "receipt_hash": self.receipt_hash,
                "released_at": self.released_at.astimezone(timezone.utc).isoformat(),
                "signer_key_id": self.signer_key_id,
            }
        )


@dataclass(frozen=True)
class DTCCPositionTwin:
    twin_id: str
    cusip: str
    custodian_id: str
    control_account_id: str
    lot_id: str
    pledgor_uei: str
    quantity: float
    par_value_usd: float
    remaining_maturity_years: float
    encumbrance_state: EncumbranceState = EncumbranceState.UNENCUMBERED
    lien_priority: int = 0  # 0 = unencumbered; 1 = GSA first-priority lien
    gsa_contract_id: str | None = None
    supersedes_twin_id: str | None = None

    @property
    def lot_key(self) -> tuple[str, str, str]:
        return (self.custodian_id, self.control_account_id, self.lot_id)


def tenor_haircut_rate(remaining_maturity_years: float, stress_regime: bool = False) -> float:
    """Deterministic U.S. Treasury haircut schedule aligned with repo market haircuts."""
    if remaining_maturity_years <= 1.0:
        base, add_on = 0.020, 0.010
    elif remaining_maturity_years <= 5.0:
        base, add_on = 0.035, 0.015
    elif remaining_maturity_years <= 10.0:
        base, add_on = 0.055, 0.020
    else:
        base, add_on = 0.085, 0.025
    return base + (add_on if stress_regime else 0.0)


class OneTwinCollateralEngine:
    """
    Executable DTCC same-CUSIP One-Twin-Per-Position collateral engine.
    Scope: PROPOSED_PILOT_NOT_CURRENT_GSA_PRACTICE.
    Enforces four-layer double-pledge prevention, Gate B2 invariants, and Gate E3 principal control.
    """

    INITIAL_COVERAGE_FLOOR = 1.03
    WARNING_COVERAGE_FLOOR = 1.005
    MARGIN_CALL_FLOOR = 1.00
    MAX_ORACLE_AGE_SEC = 120
    MIN_AAVE_HEALTH_FACTOR = 1.75

    def __init__(
        self,
        gate_b2: GateB2Validator,
        gate_e3: GateE3Controller,
        kill_switch: KillSwitchController,
        release_signature_verifier: Callable[[str, str, str], bool] | None = None,
    ) -> None:
        self.pilot_scope = PILOT_SCOPE
        self._gate_b2 = gate_b2
        self._gate_e3 = gate_e3
        self._kill_switch = kill_switch
        # Production must inject a verifier backed by the trusted GSA/DTC
        # signer registry. No verifier means releases fail closed.
        self._release_signature_verifier = release_signature_verifier
        self._twins: dict[str, DTCCPositionTwin] = {}
        self._active_lot_keys: set[tuple[str, str, str]] = set()
        self._dtc_custody_locks: dict[tuple[str, str, str], str] = {}
        self.history: list[dict[str, Any]] = []

    def mint_twin(self, twin: DTCCPositionTwin) -> str:
        """Layer 1 & 2: Enforces strictly one active twin per (custodian_id, control_account_id, lot_id)."""
        content_hash = self._gate_b2.validate_twin_write(
            twin=twin,
            existing_lot_keys=self._active_lot_keys,
            is_new_mint=True,
        )
        self._twins[twin.twin_id] = twin
        self._active_lot_keys.add(twin.lot_key)
        self.history.append({"event": "MINT_TWIN", "twin_id": twin.twin_id, "content_sha256": content_hash})
        return content_hash

    def get_twin(self, twin_id: str) -> DTCCPositionTwin:
        if twin_id not in self._twins:
            raise KeyError(f"Unknown twin_id: {twin_id}")
        return self._twins[twin_id]

    def compute_haircutted_value(
        self,
        twin: DTCCPositionTwin,
        attestation: ChainlinkCollateralAttestation,
        stress_regime: bool = False,
    ) -> tuple[float, float]:
        if attestation.answered_at.tzinfo is None or attestation.answered_at.utcoffset() is None:
            raise StaleAttestationError("Chainlink attestation timestamp must be timezone-aware")
        now = datetime.now(timezone.utc)
        age = (now - attestation.answered_at.astimezone(timezone.utc)).total_seconds()
        if age < 0:
            raise StaleAttestationError("Chainlink attestation timestamp is in the future")
        if age > self.MAX_ORACLE_AGE_SEC:
            raise StaleAttestationError(f"Chainlink attestation stale: {age:.1f}s > {self.MAX_ORACLE_AGE_SEC}s")
        if not attestation.round_id or not attestation.proof_hash:
            raise StaleAttestationError("Chainlink attestation round_id and proof_hash are required")
        numeric_values = (
            twin.quantity,
            twin.remaining_maturity_years,
            attestation.clean_price_per_unit,
            attestation.accrued_interest_per_unit,
            attestation.por_verified_qty,
        )
        if not all(math.isfinite(value) for value in numeric_values):
            raise StaleAttestationError("Non-finite quantity, maturity, price, interest, or PoR quantity")
        if twin.quantity <= 0 or twin.remaining_maturity_years < 0 or attestation.clean_price_per_unit <= 0:
            raise StaleAttestationError("Quantity and clean price must be positive; maturity cannot be negative")
        if attestation.por_verified_qty < twin.quantity:
            raise StaleAttestationError(
                f"Chainlink PoR shortfall: verified {attestation.por_verified_qty} < lot {twin.quantity}"
            )
        if type(attestation.active_lien_count) is not int or attestation.active_lien_count < 0:
            raise StaleAttestationError("Chainlink active_lien_count must be a non-negative integer")
        if attestation.eligibility_verified is not True:
            raise StaleAttestationError("Chainlink eligibility check must be explicitly true")
        haircut = tenor_haircut_rate(twin.remaining_maturity_years, stress_regime=stress_regime)
        dirty_price = attestation.clean_price_per_unit + attestation.accrued_interest_per_unit
        haircutted_val = dirty_price * twin.quantity * (1.0 - haircut)
        if not math.isfinite(haircutted_val) or haircutted_val <= 0:
            raise StaleAttestationError("Calculated collateral value is not finite and positive")
        return round(haircutted_val, 2), haircut

    def stage_gsa_pledge(
        self,
        proposal_id: str,
        twin_id: str,
        gsa_contract_id: str,
        required_coverage_usd: float,
        attestation: ChainlinkCollateralAttestation,
        ttl_seconds: int = 300,
    ) -> dict[str, Any]:
        self._kill_switch.assert_armed("dtcc_collateral_rail")
        if not math.isfinite(required_coverage_usd) or required_coverage_usd <= 0:
            raise CollateralCoverageError("Required coverage must be finite and greater than zero")
        if ttl_seconds <= 0:
            raise ValueError("Proposal TTL must be a positive number of seconds")
        if not proposal_id or not gsa_contract_id:
            raise ValueError("proposal_id and gsa_contract_id are required")
        twin = self.get_twin(twin_id)
        self._assert_lot_unencumbered(twin, attestation)
        haircutted_val, haircut = self.compute_haircutted_value(twin, attestation)
        coverage = haircutted_val / required_coverage_usd
        if coverage < self.INITIAL_COVERAGE_FLOOR:
            raise CollateralCoverageError(
                f"Initial pledge coverage {coverage:.4f} below {self.INITIAL_COVERAGE_FLOOR:.2f} floor"
            )
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=ttl_seconds)
        p_hash = sha256_canonical(
            {
                "action": "INITIAL_GSA_PLEDGE",
                "twin_id": twin.twin_id,
                "cusip": twin.cusip,
                "lot_key": twin.lot_key,
                "gsa_contract_id": gsa_contract_id,
                "required_coverage_usd": round(required_coverage_usd, 2),
                "haircutted_value_usd": haircutted_val,
                "haircut_rate": haircut,
                "lien_priority": 1,
                "round_id": attestation.round_id,
            }
        )
        reg = self._gate_e3.register_pending_proposal(proposal_id, p_hash, expires_at)
        reg.update({"haircutted_value_usd": haircutted_val, "coverage_ratio": round(coverage, 4)})
        return reg

    def execute_gsa_pledge(
        self,
        proposal_id: str,
        proposal_hash: str,
        twin_id: str,
        gsa_contract_id: str,
        required_coverage_usd: float,
        attestation: ChainlinkCollateralAttestation,
        token: E3ApprovalToken,
    ) -> tuple[DTCCPositionTwin, ExecutionReceipt]:
        """Initial GSA pledge ALWAYS requires E3-LIVE principal approval."""
        if not math.isfinite(required_coverage_usd) or required_coverage_usd <= 0:
            raise CollateralCoverageError("Required coverage must be finite and greater than zero")
        if not proposal_id or not proposal_hash or not gsa_contract_id:
            raise ValueError("proposal_id, proposal_hash, and gsa_contract_id are required")
        twin = self.get_twin(twin_id)
        self._assert_lot_unencumbered(twin, attestation)
        haircutted_val, haircut = self.compute_haircutted_value(twin, attestation)
        if haircutted_val / required_coverage_usd < self.INITIAL_COVERAGE_FLOOR:
            raise CollateralCoverageError("Haircutted coverage dropped below 103% floor prior to execution")

        # Reconstruct the exact staged payload immediately before consuming
        # Gate E3 approval. This binds the approval to the contract, lot,
        # coverage floor, valuation, haircut and oracle round actually used.
        execution_hash = sha256_canonical(
            {
                "action": "INITIAL_GSA_PLEDGE",
                "twin_id": twin.twin_id,
                "cusip": twin.cusip,
                "lot_key": twin.lot_key,
                "gsa_contract_id": gsa_contract_id,
                "required_coverage_usd": round(required_coverage_usd, 2),
                "haircutted_value_usd": haircutted_val,
                "haircut_rate": haircut,
                "lien_priority": 1,
                "round_id": attestation.round_id,
            }
        )
        if execution_hash != proposal_hash:
            raise ValueError("Execution payload does not match the staged Gate E3 proposal hash")

        receipt = self._gate_e3.authorize_live(
            proposal_id=proposal_id,
            proposal_hash=proposal_hash,
            venue="dtcc_collateral_rail",
            action_type="INITIAL_GSA_PLEDGE",
            notional_usd=haircutted_val,
            token=token,
        )
        self._kill_switch.assert_armed("dtcc_collateral_rail")
        self._gate_b2.validate_receipt_write(receipt)

        locked_twin = replace(
            twin,
            encumbrance_state=EncumbranceState.LOCKED_GSA_LIEN_1,
            lien_priority=1,
            gsa_contract_id=gsa_contract_id,
        )
        self._twins[twin_id] = locked_twin
        self._dtc_custody_locks[twin.lot_key] = f"LIEN_PRIORITY_1:{gsa_contract_id}"
        self.history.append(
            {
                "event": "LOCKED_GSA_LIEN_1",
                "twin_id": twin_id,
                "gsa_contract_id": gsa_contract_id,
                "receipt_sha256": receipt.content_sha256,
            }
        )
        return locked_twin, receipt

    def evaluate_margin(
        self,
        twin_id: str,
        required_coverage_usd: float,
        attestation: ChainlinkCollateralAttestation,
        stress_regime: bool = False,
    ) -> dict[str, Any]:
        twin = self.get_twin(twin_id)
        haircutted_val, haircut = self.compute_haircutted_value(twin, attestation, stress_regime=stress_regime)
        ratio = haircutted_val / required_coverage_usd
        if ratio < self.MARGIN_CALL_FLOOR:
            status = "MARGIN_CALL"
        elif ratio < self.WARNING_COVERAGE_FLOOR:
            status = "WARNING"
        else:
            status = "OK"
        return {
            "twin_id": twin_id,
            "status": status,
            "haircutted_value_usd": haircutted_val,
            "haircut_rate": haircut,
            "coverage_ratio": round(ratio, 4),
            "shortfall_usd": round(max(0.0, required_coverage_usd - haircutted_val), 2),
        }

    def substitute_twin_atomic_dvr(
        self,
        old_twin_id: str,
        new_twin_id: str,
        required_coverage_usd: float,
        new_attestation: ChainlinkCollateralAttestation,
        auth_track: AuthTrack,
        proposal_id: str | None = None,
        token: E3ApprovalToken | None = None,
        mandate_id: str | None = None,
    ) -> tuple[DTCCPositionTwin, DTCCPositionTwin, ExecutionReceipt]:
        """In-memory Delivery-versus-Release simulation.

        The replacement is staged in local process memory before the old
        twin is released. This is NOT an atomic DTC, Neo4j, or smart-contract
        transaction; production requires a transactional adapter and
        reconciliation protocol across those systems."""
        if auth_track not in (AuthTrack.E3_LIVE, AuthTrack.E3_MANDATE):
            raise ValueError("auth_track must be E3_LIVE or E3_MANDATE")

        self._kill_switch.assert_armed("dtcc_collateral_rail")
        old_twin = self.get_twin(old_twin_id)
        new_twin = self.get_twin(new_twin_id)
        if old_twin.encumbrance_state != EncumbranceState.LOCKED_GSA_LIEN_1 or not old_twin.gsa_contract_id:
            raise ValueError(f"Outgoing twin {old_twin_id} is not actively locked on a GSA contract")
        self._assert_lot_unencumbered(new_twin, new_attestation)
        new_val, _ = self.compute_haircutted_value(new_twin, new_attestation)
        if new_val < required_coverage_usd:
            raise CollateralCoverageError("Replacement twin haircutted value below required coverage")

        p_hash = sha256_canonical(
            {
                "action": "SUBSTITUTE_CUSIP",
                "old_twin_id": old_twin_id,
                "new_twin_id": new_twin_id,
                "gsa_contract_id": old_twin.gsa_contract_id,
                "new_haircutted_value_usd": new_val,
            }
        )
        if auth_track == AuthTrack.E3_LIVE:
            if not proposal_id or token is None:
                raise ValueError("E3_LIVE substitution requires proposal_id and E3ApprovalToken")
            receipt = self._gate_e3.authorize_live(
                proposal_id=proposal_id,
                proposal_hash=p_hash,
                venue="dtcc_collateral_rail",
                action_type="SUBSTITUTE_CUSIP",
                notional_usd=new_val,
                token=token,
            )
        else:
            if not mandate_id:
                raise ValueError("E3_MANDATE substitution requires mandate_id")
            receipt = self._gate_e3.authorize_under_mandate(
                proposal_hash=p_hash,
                venue="dtcc_collateral_rail",
                action_type="SUBSTITUTE_CUSIP",
                notional_usd=new_val,
                slippage_bps=0,
                mandate_id=mandate_id,
                lot_state=new_twin.encumbrance_state.value,
            )

        self._kill_switch.assert_armed("dtcc_collateral_rail")
        self._gate_b2.validate_receipt_write(receipt)

        # Step 1: Lock incoming replacement lot FIRST (zero coverage gap)
        locked_new = replace(
            new_twin,
            encumbrance_state=EncumbranceState.LOCKED_GSA_LIEN_1,
            lien_priority=1,
            gsa_contract_id=old_twin.gsa_contract_id,
            supersedes_twin_id=old_twin.twin_id,
        )
        self._twins[new_twin_id] = locked_new
        self._dtc_custody_locks[new_twin.lot_key] = f"LIEN_PRIORITY_1:{old_twin.gsa_contract_id}"

        # Step 2: Release outgoing lot AFTER replacement is locked
        released_old = replace(
            old_twin,
            encumbrance_state=EncumbranceState.SUBSTITUTED,
            lien_priority=0,
            gsa_contract_id=None,
        )
        self._twins[old_twin_id] = released_old
        self._dtc_custody_locks.pop(old_twin.lot_key, None)
        return locked_new, released_old, receipt

    def release_on_performance(
        self,
        twin_id: str,
        attestation: GSAReleaseAttestation,
    ) -> DTCCPositionTwin:
        """Release only after a trusted external signer verifier authenticates the receipt."""
        if self._release_signature_verifier is None:
            raise RuntimeError("No trusted GSA/DTC release-signature verifier configured; release blocked")
        twin = self.get_twin(twin_id)
        if twin.encumbrance_state != EncumbranceState.LOCKED_GSA_LIEN_1 or not twin.gsa_contract_id:
            raise ValueError(f"Twin {twin_id} is not locked on a GSA contract")
        if attestation.twin_id != twin_id or attestation.gsa_contract_id != twin.gsa_contract_id:
            raise ValueError("GSA release attestation does not match the locked twin and contract")
        if len(attestation.receipt_hash) != 64 or not all(
            char in "0123456789abcdefABCDEF" for char in attestation.receipt_hash
        ):
            raise ValueError("GSA release receipt must be a 64-character SHA-256 hex digest")
        if not attestation.signer_key_id or not attestation.signature:
            raise ValueError("GSA release signer key ID and signature are required")
        if attestation.released_at.tzinfo is None or attestation.released_at.utcoffset() is None:
            raise ValueError("GSA release timestamp must be timezone-aware")
        if attestation.released_at.astimezone(timezone.utc) > datetime.now(timezone.utc):
            raise ValueError("GSA release timestamp cannot be in the future")
        if not self._release_signature_verifier(
            attestation.signer_key_id,
            attestation.canonical_message(),
            attestation.signature,
        ):
            raise PermissionError("GSA release signature verification failed; release blocked")
        released = replace(
            twin,
            encumbrance_state=EncumbranceState.RELEASED,
            lien_priority=0,
            gsa_contract_id=None,
        )
        self._twins[twin_id] = released
        self._dtc_custody_locks.pop(twin.lot_key, None)
        self.history.append(
            {
                "event": "RELEASE_ON_PERFORMANCE",
                "twin_id": twin_id,
                "gsa_contract_id": attestation.gsa_contract_id,
                "gsa_release_receipt_hash": attestation.receipt_hash,
                "signer_key_id": attestation.signer_key_id,
            }
        )
        return released

    def authorize_aave_working_capital_borrow(
        self,
        twin_id: str,
        borrow_usdc: float,
        projected_health_factor: float,
        attestation: ChainlinkCollateralAttestation,
        auth_track: AuthTrack,
        proposal_id: str | None = None,
        token: E3ApprovalToken | None = None,
        mandate_id: str | None = None,
    ) -> ExecutionReceipt:
        """
        Lane B Working Capital Bridge: Strictly allows ONLY UNENCUMBERED lots.
        Enforces all four double-pledge prevention locks before Aave borrow authorization.
        """
        if auth_track not in (AuthTrack.E3_LIVE, AuthTrack.E3_MANDATE):
            raise ValueError("auth_track must be E3_LIVE or E3_MANDATE")
        self._kill_switch.assert_armed("aave")
        twin = self.get_twin(twin_id)
        # Four-layer double-pledge enforcement
        self._assert_lot_unencumbered(twin, attestation)
        self._gate_b2.validate_no_double_pledge_edge(twin, "FINANCED_BY")

        if projected_health_factor < self.MIN_AAVE_HEALTH_FACTOR:
            raise CollateralCoverageError(
                f"Projected Aave Health Factor {projected_health_factor} below {self.MIN_AAVE_HEALTH_FACTOR} floor"
            )
        self.compute_haircutted_value(twin, attestation)

        p_hash = sha256_canonical(
            {
                "action": "AAVE_BORROW",
                "twin_id": twin_id,
                "borrow_usdc": round(borrow_usdc, 2),
                "projected_health_factor": round(projected_health_factor, 4),
            }
        )
        if auth_track == AuthTrack.E3_LIVE:
            if not proposal_id or token is None:
                raise ValueError("E3_LIVE Aave borrow requires proposal_id and E3ApprovalToken")
            receipt = self._gate_e3.authorize_live(
                proposal_id=proposal_id,
                proposal_hash=p_hash,
                venue="aave",
                action_type="AAVE_BORROW",
                notional_usd=borrow_usdc,
                token=token,
            )
        else:
            if not mandate_id:
                raise ValueError("E3_MANDATE Aave borrow requires mandate_id")
            receipt = self._gate_e3.authorize_under_mandate(
                proposal_hash=p_hash,
                venue="aave",
                action_type="AAVE_BORROW",
                notional_usd=borrow_usdc,
                slippage_bps=0,
                mandate_id=mandate_id,
                health_factor=projected_health_factor,
                lot_state=twin.encumbrance_state.value,
            )

        self._kill_switch.assert_armed("aave")
        self._gate_b2.validate_receipt_write(receipt)
        return receipt

    def _assert_lot_unencumbered(
        self,
        twin: DTCCPositionTwin,
        attestation: ChainlinkCollateralAttestation,
    ) -> None:
        # Lock 1: DTC Custody Control-Account Lock
        if twin.lot_key in self._dtc_custody_locks:
            raise DoublePledgeError(f"DTC Custody Lock active on lot {twin.lot_key}")
        # Lock 2: One-Twin Smart-Contract Transfer Hook State
        if twin.encumbrance_state == EncumbranceState.LOCKED_GSA_LIEN_1 or twin.lien_priority != 0:
            raise DoublePledgeError(f"Token transfer hook locked: twin {twin.twin_id} has active GSA lien")
        # Lock 3: Chainlink PoR Lien-Count Attestation
        if attestation.active_lien_count > 0:
            raise DoublePledgeError(
                f"Chainlink PoR reports {attestation.active_lien_count} active lien(s) on lot {twin.lot_id}"
            )
        # Lock 4: Gate B2 Graph Double-Pledge Guard
        self._gate_b2.validate_no_double_pledge_edge(twin, "PLEDGED_TO_CONTRACT")
