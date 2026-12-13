"""Governed GSA intake: validate and preview source-linked proposals only.

This module deliberately has no filesystem, Neo4j, network, or credential
side effects. A valid submission is an ephemeral proposal for human review;
it is not an admitted graph fact and does not authorize any mutation.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any

PC001_PROHIBITED = frozenset({
    "CONTROLS", "OWNS", "FINANCES", "EXECUTES_C2",
})
FORBIDDEN_CAUSAL = frozenset({
    "CAUSES", "DRIVES", "TRIGGERS", "LEADS_TO", "IMPACTS", "FORCES",
    "PROVES", "INDUCES", "BECAUSE_OF", "PREDICTS_CAUSALLY", "MOVES",
    "GUARANTEES", "WINS", "DISQUALIFIES",
})
REQUIRED_FIELDS = (
    "source_id", "source_locator", "retrieved_at", "subject",
    "predicate_candidate", "object", "claim_text",
)


class GSAIntakeError(ValueError):
    """Raised when a GSA intake record is incomplete or interdicted."""


def _utc_timestamp(value: str) -> str:
    raw = value.strip()
    if not raw:
        raise GSAIntakeError("INCOMPLETE_PROVENANCE: retrieved_at is required")
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError as exc:
        raise GSAIntakeError("retrieved_at must be an ISO-8601 timestamp") from exc
    if parsed.tzinfo is None:
        raise GSAIntakeError("retrieved_at must include a timezone (UTC recommended)")
    return parsed.isoformat().replace("+00:00", "Z")


def build_gsa_proposal(fields: dict[str, str]) -> dict[str, Any]:
    """Validate intake fields and return a non-persistent review proposal."""
    normalized = {key: (fields.get(key) or "").strip()
                  for key in (*REQUIRED_FIELDS, "record_type", "notes", "agency", "contract_vehicle", "uei", "piid", "solicitation_number", "award_number", "record_date")}
    missing = [key for key in REQUIRED_FIELDS if not normalized[key]]
    if missing:
        raise GSAIntakeError(
            "INCOMPLETE_PROVENANCE / INCOMPLETE_INTAKE: missing "
            + ", ".join(missing)
        )

    predicate = normalized["predicate_candidate"].upper()
    if predicate in PC001_PROHIBITED:
        raise GSAIntakeError(
            f"PC-001 FAIL-CLOSED: {predicate} is prohibited; reject and quarantine "
            "the original assertion. It must never be downgraded or relabeled."
        )
    if predicate in FORBIDDEN_CAUSAL:
        raise GSAIntakeError(
            f"PC-001 FAIL-CLOSED: causal predicate {predicate} is prohibited; "
            "no neutral relationship is inferred."
        )

    retrieved_at = _utc_timestamp(normalized["retrieved_at"])
    return {
        "record_type": normalized["record_type"] or "GSA_SOURCE_OBSERVATION",
        "epistemic_status": "SOURCE_REPORTED",
        "review_status": "PENDING_HUMAN_REVIEW",
        "source": {
            "source_id": normalized["source_id"],
            "source_locator": normalized["source_locator"],
            "retrieved_at": retrieved_at,
        },
        "record_context": {
            "agency": normalized["agency"],
            "contract_vehicle": normalized["contract_vehicle"],
            "uei": normalized["uei"],
            "piid": normalized["piid"],
            "solicitation_number": normalized["solicitation_number"],
            "award_number": normalized["award_number"],
            "record_date": normalized["record_date"],
        },
        "claim_candidate": {
            "subject": normalized["subject"],
            "predicate_candidate": predicate,
            "object": normalized["object"],
            "statement": normalized["claim_text"],
            "notes": normalized["notes"],
        },
        "governance": {
            "pc001": "FAIL_CLOSED",
            "human_review_required": True,
            "graph_mutation_authorized": False,
            "gate_e3_status": "NOT_REQUESTED",
            "persistence": "NONE",
            "proposal_only": True,
        },
        "disclaimer": (
            "This is an ephemeral intake preview, not a verified fact, "
            "GSA determination, award, endorsement, or graph write."
        ),
    }
