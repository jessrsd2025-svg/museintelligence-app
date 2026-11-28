# conftest.py — Shared helpers for the Deep Agents acceptance suite.
#
# Location: tests/acceptance/deepagents/ (reconciliation-build change set).
# Framework: Python unittest (stdlib). pytest, deepagents, and langgraph are
# NOT installed in this VM, so runtime-dependent checks (real LangGraph
# interrupt/resume, compiled-graph middleware assembly, installed deepagents
# version) skip gracefully with a clear reason; everything else validates the
# registry and contracts as committed YAML plus the governance rules as
# reference implementations in this file.
#
# The reference implementations here (adjudicate_causal_predicate,
# check_provenance_triad, verify_approval, ...) encode the APPROVED
# governance rules so the tests can assert behaviour. They are test-side
# specifications, NOT production code: the production enforcement lives in
# museintelligence/gates.py, tools/aequitas_gate_linter.py and
# museintelligence/quarantine.py (Gate C, PENDING).
#
# Epistemic status: SOURCE_REPORTED / GENERATED_ANALYSIS until Gate E3.
# Sources: agents.md @ 7855740 (§2, §3, §5, §6, §8); governance/PC-001-amendment.md;
# governance/policy_conflict_register.md; SRC-CHATGPT-RECONCILIATION-2026-11-28.

import hashlib
import importlib.util
import json
import re
from pathlib import Path

import yaml

SUITE_DIR = Path(__file__).resolve().parent
BUILD_ROOT = SUITE_DIR.parents[2]  # reconciliation-build/
REGISTRY_PATH = BUILD_ROOT / "agents" / "registry.yaml"
CONTRACTS_DIR = BUILD_ROOT / "agents" / "contracts"
AMENDMENT_PATH = BUILD_ROOT / "governance" / "PC-001-amendment.md"
REGISTER_PATH = BUILD_ROOT / "governance" / "policy_conflict_register.md"

# True only when the Deep Agents / LangGraph runtime is importable. Used to
# skip (not fail) the runtime-dependent specification tests.
RUNTIME_AVAILABLE = (
    importlib.util.find_spec("deepagents") is not None
    and importlib.util.find_spec("langgraph") is not None
)

REGISTRY_ID = "MUSE-ICD203-DEEPAGENTS-REGISTRY"
REGISTRY_VERSION = "1.0"
# Deep Agents baseline 0.7.42 (released 2026-11-26; baseline update
# 2026-11-28, approved by Jesse Marshall). The 0.7.41 inspection is
# HISTORICAL only. Source: ~/workspace/notes/deepagents-0.7.42-reconciliation.md.
BASELINE_VERSION = "0.7.42"
BASELINE_RELEASED = "2026-11-26"
MINIMUM_VERSION = ">=0.7.42"
PIN_CANDIDATE = "bbda2294c784600b507551eb7858d42de44b75d8"  # 0.7.42 release commit
PIN_CANDIDATE_MESSAGE = "release(deepagents): 0.7.42 (#8008)"
PIN_CANDIDATE_DATE = "2026-11-26T06:04:49Z"
SUPERSEDED_PIN = "87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a"  # NOT the release commit
SUPERSEDED_PIN_MESSAGE = "fix(talon): keep MCP status tool schema stable across reloads (#8022)"
LIVE_HEAD_SHORT = "575b6d92"  # live HEAD 2026-11-28, past 0.7.42
QWEN_PIN_CANDIDATE = "a09a35458c702b33eeacc393d103063234e8bc28"
EXPECTED_AGENTS = ["ingest", "research", "graph", "gate", "render"]
EXPECTED_OODA = {
    "ingest": "Observe",
    "research": "Observe",
    "graph": "Orient",
    "gate": "Decide",
    "render": "Act",
}
EXPECTED_DELIVERABLES = {
    "ingest": "IngestReport",
    "research": "ResearchReport",
    "graph": "GraphContextReport",
    "gate": "GateVerdictReport",
    "render": "RenderReport",
}
SIX_SPECIALISTS = [
    "primary_source_researcher",
    "graph_context_reader",
    "chainlink_observer",
    "provenance_auditor",
    "contradiction_analyst",
    "adversarial_critic",
]
# agents.md §6, trigger 3 — the six deterministic interdiction triggers.
SIX_TRIGGERS = [
    "INCOMPLETE_PROVENANCE",
    "SIMILARITY_IS_NOT_CORROBORATION",
    "MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE",
    "GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE",
    "PROHIBITED_CAUSAL_RELATIONSHIP",
    "SILENT_EPISTEMIC_UPGRADE",
]
# agents.md §8.1 — the 18 AEQUITAS gates.
GATE_IDS_18 = [
    "A1", "A2", "A3", "A4",
    "B1", "B2", "B3", "B4",
    "C1", "C2", "C3", "C4",
    "D1", "D2", "D3",
    "E1", "E2", "E3",
]
PROHIBITED_CAUSAL_PREDICATES = ["CONTROLS", "OWNS", "FINANCES", "EXECUTES_C2"]
NEUTRAL_PREDICATES = ["RELATED_TO", "MENTIONED_WITH", "SUPPORTED_BY", "QUARANTINED_AS"]
PROVENANCE_TRIAD = ["source_id", "source_locator", "retrieval_timestamp"]
# test_isolation.py sentinel: must never appear in any isolated child context.
PARENT_SECRET_SENTINEL = "PARENT_SECRET_SENTINEL_7821"

_HEX40 = re.compile(r"^[0-9a-f]{40}$")


def load_yaml(path):
    with open(path, encoding="utf-8") as fh:
        return yaml.safe_load(fh)


def load_registry():
    return load_yaml(REGISTRY_PATH)


def load_contract(name):
    return load_yaml(CONTRACTS_DIR / f"{name}.yaml")


def load_contracts():
    return {name: load_contract(name) for name in EXPECTED_AGENTS}


def is_40_hex(value):
    return isinstance(value, str) and bool(_HEX40.match(value))


def canonical_json(payload):
    """RFC 8785-style canonical JSON (sorted keys, no whitespace).

    The production canonicaliser is museintelligence/provenance.py; this is
    the test-side equivalent for asserting hash stability.
    """
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def canonical_sha256(payload):
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def check_provenance_triad(obj):
    """Return the list of missing provenance-triad fields (agents.md §6.2).

    A missing field fires INCOMPLETE_PROVENANCE and fails/quarantines.
    """
    return [f for f in PROVENANCE_TRIAD if not obj.get(f)]


def adjudicate_causal_predicate(predicate, source_id, source_locator,
                               retrieval_timestamp):
    """Reference implementation of the APPROVED PC-001 fail-closed rule.

    Any asserted prohibited causal predicate is REJECTED — never downgraded
    to RELATED_TO or any other neutral predicate. Returns the audit record
    (governance/PC-001-amendment.md §2–§3).
    """
    assertion = {
        "predicate": predicate,
        "source_id": source_id,
        "source_locator": source_locator,
        "retrieval_timestamp": retrieval_timestamp,
    }
    return {
        "conflict_id": "PC-001",
        "original_predicate": predicate,
        "source_id": source_id,
        "source_locator": source_locator,
        "retrieval_timestamp": retrieval_timestamp,
        "original_assertion_hash": canonical_sha256(assertion),
        "disposition": "REJECTED_CAUSAL_PREDICATE",
        "quarantine_required": True,
        "human_review_required": True,
    }


def admit_neutral_relationship(predicate, evidence):
    """A neutral relationship is admitted ONLY on its own evidence.

    evidence must carry the full provenance triad. A rejected causal
    assertion never establishes a neutral relationship (PC-001 §2.5–§2.6).
    """
    if predicate not in NEUTRAL_PREDICATES:
        return {"admitted": False, "reason": "not a neutral predicate"}
    missing = check_provenance_triad(evidence or {})
    if missing:
        return {"admitted": False, "reason": "missing provenance triad",
                "missing": missing}
    return {"admitted": True, "predicate": predicate}


def similarity_corroborates(score):
    """SIMILARITY_IS_NOT_CORROBORATION: no similarity score corroborates.

    Even 0.99 similarity cannot merge nodes or serve as independent
    corroboration (agents.md §6.3).
    """
    return False


def market_signal_is_event_evidence(confidence):
    """MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE: market data is SENTIMENT_ONLY."""
    return False


def generated_summary_is_source_evidence():
    """GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE: summaries are not sources."""
    return False


def verify_approval(approval, payload):
    """An approval authorises ONLY the exact payload hash it was given.

    HASH-A approval does not authorise HASH-B (test_human_approval.py).
    """
    return approval.get("payload_sha256") == canonical_sha256(payload)


class ApprovalLedger:
    """Replay protection: each approval id may be consumed exactly once."""

    def __init__(self):
        self._used = set()

    def use(self, approval_id):
        if approval_id in self._used:
            return False
        self._used.add(approval_id)
        return True


def path_matches(pattern, path):
    """Minimal FilesystemPermission-style glob: trailing /** and /**/ prefixes."""
    if pattern.endswith("/**"):
        prefix = pattern[:-3]
        return path == prefix or path.startswith(prefix + "/")
    if pattern.startswith("**/"):
        return path.endswith(pattern[2:])
    return pattern == path


def path_covered(patterns, path):
    return any(path_matches(p, path) for p in patterns)


def release_blocked_reasons(registry):
    """Why production release is currently BLOCKED (Gate E, PENDING).

    PC-003 is RESOLVED (baseline 0.7.42, minimum >=0.7.42, pin bbda2294…
    agree), but the pin is still a CANDIDATE: it must be re-verified via
    TOOL-GH-01 at Gate A3 and approved before install, so release stays
    blocked on that obligation plus the Qwen pin (PC-007) and the gates.
    """
    reasons = []
    pin_status = registry["harness"]["pin_status"]
    if pin_status == "CANDIDATE":
        reasons.append("deepagents harness pin CANDIDATE (bbda2294…): "
                       "re-verify via TOOL-GH-01 at Gate A3 before install")
    elif pin_status != "VERIFIED":
        reasons.append(f"deepagents harness pin {pin_status} (PC-003)")
    if registry["model"]["pin_status"] != "APPLIED":
        reasons.append("Qwen model pin UNAPPLIED (PC-007)")
    gates = {g["id"]: g["status"] for g in registry["release_gates"]}
    for gate_id in ("Gate-A", "Gate-B", "Gate-C", "Gate-D", "Gate-E"):
        if gates.get(gate_id) != "COMPLETE":
            reasons.append(f"{gate_id} not COMPLETE (status {gates.get(gate_id)})")
    return reasons
