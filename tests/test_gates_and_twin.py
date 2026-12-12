from __future__ import annotations

from datetime import datetime, timedelta, timezone
import unittest

from collateral_twin import (
    ChainlinkCollateralAttestation,
    CollateralCoverageError,
    DoublePledgeError,
    DTCCPositionTwin,
    GSAReleaseAttestation,
    EncumbranceState,
    OneTwinCollateralEngine,
    StaleAttestationError,
)
from gates.gate_b2 import GateB2RejectedError, GateB2Validator, PC001ViolationError, sha256_canonical
from gates.gate_e3 import (
    AuthorizationMandate,
    AuthTrack,
    E3ApprovalToken,
    EscalateToE3LiveError,
    GateE3Controller,
    GateE3RejectedError,
    KillSwitchController,
    PreAuthorizedBound,
    RiskLimits,
    sign_hmac,
)
from market import (
    MarketSignal,
    OracleAttestation,
    RiskEngine,
    SignalType,
    TradeProposal,
    TradeSide,
    Venue,
)

SECRET = "muse-test-signing-key-2026-strict"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _fresh_attestation(qty: float = 1000.0, active_liens: int = 0) -> ChainlinkCollateralAttestation:
    return ChainlinkCollateralAttestation(
        round_id="cl-round-9001",
        clean_price_per_unit=100.0,
        accrued_interest_per_unit=0.5,
        por_verified_qty=qty,
        active_lien_count=active_liens,
        eligibility_verified=True,
        answered_at=_now(),
        proof_hash="0xproofhash1234567890abcdef",
    )


def _sign_live_token(proposal_hash: str, nonce: str = "nonce-1", principal: str = "jesse") -> E3ApprovalToken:
    sig = sign_hmac(SECRET, f"E3_LIVE|{principal}|{proposal_hash}|{nonce}")
    return E3ApprovalToken(
        approval_id=f"appr-{nonce}",
        principal_id=principal,
        proposal_hash=proposal_hash,
        nonce=nonce,
        approved_at=_now(),
        signature=sig,
    )


class TestGatesAndTwin(unittest.TestCase):
    def test_gate_b2_pc001_blocks_causal_predicates_and_destructive_cypher(self) -> None:
        b2 = GateB2Validator()
        with self.assertRaises(PC001ViolationError):
            b2.validate_predicates(["CAUSES"])
        with self.assertRaises(PC001ViolationError):
            b2.validate_predicates(["TRIGGERS"])
        with self.assertRaises(GateB2RejectedError):
            b2.assert_no_destructive_cypher("MATCH (n) DETACH DELETE n")
        b2.validate_predicates(["OBSERVES", "ATTESTED_BY", "COMPUTED_FROM", "TWIN_OF", "APPROVED_BY_E3"])

    def test_gate_b2_requires_lineage_for_derived_signals(self) -> None:
        b2 = GateB2Validator()
        att = OracleAttestation("chainlink", "0xfeed", "r1", _now(), "0xhash", "onchain_feed")
        derived_without_lineage = MarketSignal(
            signal_id="sig-curve-1",
            venue=Venue.TREASURY_BROKER,
            instrument_id="UST-2S10S",
            signal_type=SignalType.TREASURY_YIELD_CURVE,
            value={"spread_bps": 42.5},
            provenance="brokertec://ust",
            observed_at=_now(),
            ingested_at=_now(),
            oracle_attestation=att,
            confidence=1.0,
            computed_from_signal_ids=(),
        )
        with self.assertRaises(GateB2RejectedError):
            b2.validate_signal_write(derived_without_lineage)

    def test_gate_e3_rejects_regex_text_tampering_expiry_and_replay(self) -> None:
        e3 = GateE3Controller(secret_key=SECRET)
        p_hash = sha256_canonical({"order": "buy-ust", "usd": 10000})
        e3.register_pending_proposal("prop-1", p_hash, _now() + timedelta(minutes=5))

        with self.assertRaises(GateE3RejectedError):
            e3.authorize_live(
                "prop-1",
                p_hash,
                "buidl",
                "BUY",
                10000.0,
                "PASS APPROVED JESSE",  # type: ignore[arg-type]
            )

        bad_token = _sign_live_token(p_hash, nonce="n-bad")
        with self.assertRaises(GateE3RejectedError):
            e3.authorize_live("prop-1", "tampered-hash", "buidl", "BUY", 10000.0, bad_token)

        good_token = _sign_live_token(p_hash, nonce="n-good")
        receipt = e3.authorize_live("prop-1", p_hash, "buidl", "BUY", 10000.0, good_token)
        self.assertEqual(len(receipt.content_sha256), 64)

        e3.register_pending_proposal("prop-2", p_hash, _now() + timedelta(minutes=5))
        with self.assertRaises(GateE3RejectedError):
            e3.authorize_live("prop-2", p_hash, "buidl", "BUY", 10000.0, good_token)

    def test_gate_e3_preauthorized_mandate_bounds_and_instant_revocation(self) -> None:
        e3 = GateE3Controller(secret_key=SECRET)
        bound = PreAuthorizedBound(
            bound_id="bnd-aave-1",
            action_type="AAVE_BORROW",
            venue="aave",
            max_single_usd=20_000.0,
            max_cumulative_usd=30_000.0,
            max_slippage_bps=25,
            min_health_factor=1.80,
            cooldown_seconds=0,
            allowed_lot_state="UNENCUMBERED",
        )
        unsigned = AuthorizationMandate(
            mandate_id="mnd-1",
            principal_id="jesse",
            bounds=(bound,),
            effective_at=_now() - timedelta(minutes=1),
            expires_at=_now() + timedelta(days=7),
            signature="",
        )
        sig = sign_hmac(SECRET, f"MANDATE|{unsigned.canonical_message()}")
        mandate = AuthorizationMandate(
            mandate_id=unsigned.mandate_id,
            principal_id=unsigned.principal_id,
            bounds=unsigned.bounds,
            effective_at=unsigned.effective_at,
            expires_at=unsigned.expires_at,
            signature=sig,
        )
        e3.register_mandate(mandate)

        r1 = e3.authorize_under_mandate(
            proposal_hash=sha256_canonical({"n": 1}),
            venue="aave",
            action_type="AAVE_BORROW",
            notional_usd=15_000.0,
            slippage_bps=10,
            mandate_id="mnd-1",
            health_factor=2.10,
            lot_state="UNENCUMBERED",
        )
        self.assertEqual(r1.auth_track, AuthTrack.E3_MANDATE)

        with self.assertRaises(EscalateToE3LiveError):
            e3.authorize_under_mandate(
                proposal_hash=sha256_canonical({"n": 2}),
                venue="aave",
                action_type="AAVE_BORROW",
                notional_usd=25_000.0,
                slippage_bps=10,
                mandate_id="mnd-1",
                health_factor=2.10,
                lot_state="UNENCUMBERED",
            )

        with self.assertRaises(EscalateToE3LiveError):
            e3.authorize_under_mandate(
                proposal_hash=sha256_canonical({"n": "init-pledge"}),
                venue="dtcc_collateral_rail",
                action_type="INITIAL_GSA_PLEDGE",
                notional_usd=5_000.0,
                slippage_bps=0,
                mandate_id="mnd-1",
            )

        e3.revoke_mandate("mnd-1", "jesse", "Principal halted working-capital bridge")
        with self.assertRaises(EscalateToE3LiveError):
            e3.authorize_under_mandate(
                proposal_hash=sha256_canonical({"n": 3}),
                venue="aave",
                action_type="AAVE_BORROW",
                notional_usd=5_000.0,
                slippage_bps=10,
                mandate_id="mnd-1",
                health_factor=2.10,
                lot_state="UNENCUMBERED",
            )

    def test_kill_switch_halts_and_requires_signed_principal_reset(self) -> None:
        ks = KillSwitchController()
        ks.trip("Stale oracle feed", venue="aave")
        with self.assertRaises(RuntimeError):
            ks.assert_armed("aave")
        with self.assertRaises(GateE3RejectedError):
            ks.reset("jesse", "invalid-signature", SECRET, "ks-n1")

        valid_sig = sign_hmac(SECRET, "RESET_KILL_SWITCH|jesse|ks-n1")
        ks.reset("jesse", valid_sig, SECRET, "ks-n1")
        ks.assert_armed("aave")

    def test_crowd_sentiment_quarantined_for_non_polymarket_trades(self) -> None:
        risk = RiskEngine(RiskLimits())
        att = OracleAttestation("polymarket_clob", "https://clob.polymarket.com", "r9", _now(), "0xpm", "signed_api")
        pm_sig = MarketSignal(
            signal_id="sig-pm-1",
            venue=Venue.POLYMARKET,
            instrument_id="pm-rate-cut-yes",
            signal_type=SignalType.POLYMARKET_CROWD_SENTIMENT,
            value={"prob": 0.68},
            provenance="polymarket://gamma",
            observed_at=_now(),
            ingested_at=_now(),
            oracle_attestation=att,
            confidence=0.68,
        )
        buidl_prop = TradeProposal(
            proposal_id="prop-buidl-1",
            venue=Venue.BUIDL,
            instrument_id="ethereum:BUIDL",
            side=TradeSide.BUY,
            notional_usd=10_000.0,
            quantity=10_000.0,
            limit_price=1.0,
            max_slippage_bps=5,
            supporting_signal_ids=("sig-pm-1",),
            aave_projected_health_factor=None,
            created_at=_now(),
            expires_at=_now() + timedelta(minutes=5),
        )
        with self.assertRaisesRegex(ValueError, "CROWD_SENTIMENT"):
            risk.validate(buidl_prop, [pm_sig])

    def test_unknown_auth_track_is_rejected_before_collateral_action(self) -> None:
        engine = OneTwinCollateralEngine(
            GateB2Validator(),
            GateE3Controller(secret_key=SECRET),
            KillSwitchController(),
        )
        with self.assertRaisesRegex(ValueError, "auth_track must be"):
            engine.authorize_aave_working_capital_borrow(
                twin_id="not-loaded",
                borrow_usdc=100.0,
                projected_health_factor=2.0,
                attestation=_fresh_attestation(),
                auth_track="UNRECOGNIZED",  # type: ignore[arg-type]
            )
        with self.assertRaisesRegex(ValueError, "auth_track must be"):
            engine.substitute_twin_atomic_dvr(
                old_twin_id="old",
                new_twin_id="new",
                required_coverage_usd=100.0,
                new_attestation=_fresh_attestation(),
                auth_track="UNRECOGNIZED",  # type: ignore[arg-type]
            )

    def test_release_fails_closed_without_trusted_external_verifier(self) -> None:
        engine = OneTwinCollateralEngine(
            GateB2Validator(),
            GateE3Controller(secret_key=SECRET),
            KillSwitchController(),
        )
        with self.assertRaisesRegex(RuntimeError, "No trusted GSA/DTC"):
            engine.release_on_performance("not-needed-before-verifier-check", None)  # type: ignore[arg-type]

    def test_one_twin_pledge_double_pledge_prevention_dvr_and_release(self) -> None:
        b2 = GateB2Validator()
        e3 = GateE3Controller(secret_key=SECRET)
        ks = KillSwitchController()
        engine = OneTwinCollateralEngine(
            b2, e3, ks,
            release_signature_verifier=lambda key_id, message, signature: signature == "test-signature",
        )

        twin_a = DTCCPositionTwin(
            twin_id="twin-tbill-a",
            cusip="912797KL0",
            custodian_id="BNY-DTC-0901",
            control_account_id="CTRL-GSA-001",
            lot_id="LOT-2026-001",
            pledgor_uei="UEI123456789",
            quantity=1000.0,
            par_value_usd=100_000.0,
            remaining_maturity_years=0.5,
        )
        engine.mint_twin(twin_a)

        with self.assertRaises(GateB2RejectedError):
            engine.mint_twin(twin_a)

        stale_att = ChainlinkCollateralAttestation(
            round_id="cl-old",
            clean_price_per_unit=100.0,
            accrued_interest_per_unit=0.5,
            por_verified_qty=1000.0,
            active_lien_count=0,
            eligibility_verified=True,
            answered_at=_now() - timedelta(seconds=300),
            proof_hash="0xstale",
        )
        with self.assertRaises(StaleAttestationError):
            engine.compute_haircutted_value(twin_a, stale_att)

        att_a = _fresh_attestation(qty=1000.0, active_liens=0)
        staged = engine.stage_gsa_pledge("pledge-1", "twin-tbill-a", "47QTCA26D0001", 90_000.0, att_a)
        token = _sign_live_token(staged["proposal_hash"], nonce="pledge-n1")

        # A valid approval for the staged payload must not authorize a
        # changed contract ID at execution time.
        with self.assertRaisesRegex(ValueError, "does not match the staged"):
            engine.execute_gsa_pledge(
                "pledge-1", staged["proposal_hash"], "twin-tbill-a",
                "47QTCA26D9999", 90_000.0, att_a, token
            )
        self.assertEqual(
            engine.get_twin("twin-tbill-a").encumbrance_state,
            EncumbranceState.UNENCUMBERED,
        )

        locked, _ = engine.execute_gsa_pledge(
            "pledge-1", staged["proposal_hash"], "twin-tbill-a", "47QTCA26D0001", 90_000.0, att_a, token
        )
        self.assertEqual(locked.encumbrance_state, EncumbranceState.LOCKED_GSA_LIEN_1)

        with self.assertRaises(DoublePledgeError):
            engine.authorize_aave_working_capital_borrow(
                twin_id="twin-tbill-a",
                borrow_usdc=20_000.0,
                projected_health_factor=2.2,
                attestation=att_a,
                auth_track=AuthTrack.E3_LIVE,
                proposal_id="bad-aave-1",
                token=token,
            )

        twin_b = DTCCPositionTwin(
            twin_id="twin-tbill-b",
            cusip="912797MN8",
            custodian_id="BNY-DTC-0901",
            control_account_id="CTRL-GSA-002",
            lot_id="LOT-2026-002",
            pledgor_uei="UEI123456789",
            quantity=1000.0,
            par_value_usd=100_000.0,
            remaining_maturity_years=0.75,
        )
        engine.mint_twin(twin_b)
        att_b = _fresh_attestation(qty=1000.0, active_liens=0)

        with self.assertRaises(CollateralCoverageError):
            engine.authorize_aave_working_capital_borrow(
                twin_id="twin-tbill-b",
                borrow_usdc=20_000.0,
                projected_health_factor=1.50,
                attestation=att_b,
                auth_track=AuthTrack.E3_LIVE,
                proposal_id="low-hf-1",
                token=token,
            )

        sub_hash = sha256_canonical(
            {
                "action": "SUBSTITUTE_CUSIP",
                "old_twin_id": "twin-tbill-a",
                "new_twin_id": "twin-tbill-b",
                "gsa_contract_id": "47QTCA26D0001",
                "new_haircutted_value_usd": 98490.0,
            }
        )
        e3.register_pending_proposal("sub-1", sub_hash, _now() + timedelta(minutes=5))
        sub_token = _sign_live_token(sub_hash, nonce="sub-n1")
        new_locked, old_released, _ = engine.substitute_twin_atomic_dvr(
            old_twin_id="twin-tbill-a",
            new_twin_id="twin-tbill-b",
            required_coverage_usd=90_000.0,
            new_attestation=att_b,
            auth_track=AuthTrack.E3_LIVE,
            proposal_id="sub-1",
            token=sub_token,
        )
        self.assertEqual(new_locked.encumbrance_state, EncumbranceState.LOCKED_GSA_LIEN_1)
        self.assertEqual(old_released.encumbrance_state, EncumbranceState.SUBSTITUTED)

        release_attestation = GSAReleaseAttestation(
            twin_id="twin-tbill-b",
            gsa_contract_id="47QTCA26D0001",
            receipt_hash="a" * 64,
            released_at=_now(),
            signer_key_id="test-gsa-key",
            signature="test-signature",
        )
        bad_release_attestation = GSAReleaseAttestation(
            twin_id="twin-tbill-b",
            gsa_contract_id="47QTCA26D0001",
            receipt_hash="b" * 64,
            released_at=_now(),
            signer_key_id="test-gsa-key",
            signature="invalid-signature",
        )
        with self.assertRaises(PermissionError):
            engine.release_on_performance("twin-tbill-b", bad_release_attestation)
        self.assertEqual(
            engine.get_twin("twin-tbill-b").encumbrance_state,
            EncumbranceState.LOCKED_GSA_LIEN_1,
        )

        final_released = engine.release_on_performance("twin-tbill-b", release_attestation)
        self.assertEqual(final_released.encumbrance_state, EncumbranceState.RELEASED)
        self.assertEqual(final_released.lien_priority, 0)


if __name__ == "__main__":
    unittest.main()