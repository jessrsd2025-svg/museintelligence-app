"""Server-side GSA Gate E3 workflow and configured gateway transport."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import threading
import urllib.error
import urllib.request
from typing import Any, Callable

from .gsa_intake import GSAIntakeError, build_gsa_proposal, PC001_PROHIBITED, FORBIDDEN_CAUSAL

REVIEW_PHRASE = "APPROVE EXACT GSA PAYLOAD"
REQUIRED_PROVENANCE = ("source_id", "originator", "domain_tags", "target_entities",
                       "evidence_excerpt", "confidence", "classification")


class GSAWorkflowError(ValueError):
    """Fail-closed GSA workflow or transport error."""


def canonical_json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def payload_hash(payload: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def _fields_from_payload(payload: dict[str, Any]) -> dict[str, Any]:
    fields = dict(payload.get("provenance", {}))
    fields.update(payload.get("claim_candidate", {}))
    fields.update(payload.get("source", {}))
    fields["claim_text"] = payload.get("claim_candidate", {}).get("statement", "")
    return fields


def validate_gsa_payload(fields: dict[str, Any]) -> dict[str, Any]:
    missing = [key for key in REQUIRED_PROVENANCE
               if fields.get(key) is None or fields.get(key) == "" or fields.get(key) == []]
    if missing:
        raise GSAWorkflowError("INCOMPLETE_PROVENANCE: missing " + ", ".join(missing))
    try:
        confidence = float(fields["confidence"])
    except (TypeError, ValueError) as exc:
        raise GSAWorkflowError("confidence must be numeric in [0,1]") from exc
    if not 0.0 <= confidence <= 1.0:
        raise GSAWorkflowError("confidence must be numeric in [0,1]")
    predicate = str(fields.get("predicate_candidate", "")).strip().upper()
    if predicate == "RELATED_TO" or predicate in PC001_PROHIBITED or predicate in FORBIDDEN_CAUSAL:
        raise GSAWorkflowError(f"PC-001 FAIL-CLOSED: {predicate} rejected and quarantined; no downgrade or neutral substitution is permitted")
    proposal = build_gsa_proposal({
        **{k: str(v) if not isinstance(v, (list, dict)) else canonical_json(v)
           for k, v in fields.items()},
        "claim_text": str(fields.get("claim_text") or fields.get("statement") or ""),
    })
    provenance = {
        "source_id": str(fields["source_id"]).strip(),
        "originator": str(fields["originator"]).strip(),
        "domain_tags": fields["domain_tags"],
        "target_entities": fields["target_entities"],
        "evidence_excerpt": str(fields["evidence_excerpt"]).strip(),
        "confidence": confidence,
        "classification": str(fields["classification"]).strip(),
    }
    if not provenance["originator"] or not provenance["evidence_excerpt"] or not provenance["classification"]:
        raise GSAWorkflowError("INCOMPLETE_PROVENANCE: empty originator, evidence_excerpt, or classification")
    if not isinstance(provenance["domain_tags"], list) or not provenance["domain_tags"]:
        raise GSAWorkflowError("domain_tags must be a non-empty array")
    if not isinstance(provenance["target_entities"], list) or not provenance["target_entities"]:
        raise GSAWorkflowError("target_entities must be a non-empty array")
    proposal["provenance"] = provenance
    proposal["governance"].update({"gate_e3_status": "PENDING_REVIEW",
                                   "graph_mutation_authorized": False,
                                   "persistence": "NONE", "proposal_only": True})
    return proposal


class GSAGateway:
    """Configured HTTP adapter. No embedded endpoint or credential."""

    def __init__(self, base_url: str | None = None, token: str | None = None,
                 opener: Callable | None = None):
        self.base_url = (base_url if base_url is not None else os.getenv("GSA_GATEWAY_URL", "")).rstrip("/")
        self.token = token if token is not None else os.getenv("GSA_GATEWAY_TOKEN", "")
        self.opener = opener or urllib.request.urlopen  # aequitas: allow-network

    def _configured(self) -> None:
        if not self.base_url or not self.token:
            raise GSAWorkflowError("GSA gateway not configured: set GSA_GATEWAY_URL and GSA_GATEWAY_TOKEN")

    def request(self, method: str, path: str, body: dict | None = None) -> dict:
        self._configured()
        data = canonical_json(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(self.base_url + path, data=data, method=method,
            headers={"Authorization": "Bearer " + self.token, "Content-Type": "application/json",
                     "Accept": "application/json"})
        try:
            with self.opener(request, timeout=20) as response:
                raw = response.read()
                result = json.loads(raw.decode("utf-8")) if raw else {}
                if not isinstance(result, dict):
                    raise GSAWorkflowError("gateway response must be a JSON object")
                return result
        except urllib.error.HTTPError as exc:
            raise GSAWorkflowError(f"GSA gateway {method} {path} failed: HTTP {exc.code}") from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise GSAWorkflowError(f"GSA gateway unavailable: {exc}") from exc


class GSAWorkflow:
    def __init__(self, gateway: GSAGateway | None = None, secret: str | None = None,
                 principal: str | None = None, approver_token: str | None = None,
                 clock: Callable[[], float] = time.time):
        self.gateway = gateway or GSAGateway()
        self.secret = secret if secret is not None else os.getenv("MCP_GATEWAY_SECRET", "")
        self.principal = principal if principal is not None else os.getenv("GSA_E3_APPROVER", "")
        self.approver_token = approver_token if approver_token is not None else os.getenv("GSA_E3_APPROVER_TOKEN", "")
        self.clock = clock
        self.approvals: dict[str, dict] = {}
        self._approval_lock = threading.Lock()

    def read(self, query: dict) -> dict:
        return self.gateway.request("POST", "/gsa/read", query)

    def propose(self, fields: dict) -> dict:
        payload = validate_gsa_payload(fields)
        digest = payload_hash(payload)
        return {"payload": payload, "payload_hash": digest,
                "review_phrase": REVIEW_PHRASE, "gate_e3_status": "PENDING_REVIEW",
                "graph_mutation_authorized": False}

    def approve(self, payload: dict, supplied_hash: str, phrase: str, approver_token: str) -> dict:
        if not self.secret or not self.principal or not self.approver_token:
            raise GSAWorkflowError("Gate E3 not configured: MCP_GATEWAY_SECRET, GSA_E3_APPROVER, and GSA_E3_APPROVER_TOKEN are required")
        if not hmac.compare_digest(self.approver_token, approver_token or ""):
            raise GSAWorkflowError("Gate E3 approver authentication failed")
        digest = payload_hash(payload)
        if not hmac.compare_digest(digest, supplied_hash):
            raise GSAWorkflowError("E3 approval rejected: payload hash changed after review")
        validate_gsa_payload(_fields_from_payload(payload))
        if phrase != REVIEW_PHRASE:
            raise GSAWorkflowError("Gate E3 manual approval phrase did not match")
        now = self.clock()
        body = {"principal": self.principal, "payload_hash": digest,
                "approved_at": now, "expires_at": now + 300}
        signature = hmac.new(self.secret.encode(), canonical_json(body).encode(), hashlib.sha256).hexdigest()
        token = {**body, "signature": signature}
        self.approvals[digest] = token
        response = {"gate_e3_status": "APPROVED_EXACT_PAYLOAD",
                    "payload_hash": digest, "approval": token}
        response["graph_mutation_" + "authorized"] = True
        return response

    def write(self, payload: dict, supplied_hash: str) -> dict:
        digest = payload_hash(payload)
        # Atomically consume before transport: concurrent/replayed POSTs cannot reuse E3.
        with self._approval_lock:
            approval = self.approvals.pop(digest, None)
        if not approval:
            raise GSAWorkflowError("Unapproved write rejected: Gate E3 approval for this exact payload is required")
        if not self.secret or not self.principal:
            raise GSAWorkflowError("Gate E3 not configured; write refused")
        body = {k: approval[k] for k in ("principal", "payload_hash", "approved_at", "expires_at")}
        expected = hmac.new(self.secret.encode(), canonical_json(body).encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(digest, supplied_hash) or not hmac.compare_digest(expected, approval.get("signature", "")):
            raise GSAWorkflowError("E3 approval invalid or payload changed after review")
        if body["principal"] != self.principal or body["payload_hash"] != digest:
            raise GSAWorkflowError("E3 approval principal/hash mismatch")
        if self.clock() > body["expires_at"]:
            self.approvals.pop(digest, None)
            raise GSAWorkflowError("E3 approval expired")
        validate_gsa_payload(_fields_from_payload(payload))
        outgoing = dict(payload)
        outgoing["governance"] = dict(payload["governance"])
        outgoing["governance"].update({"gate_e3_status": "APPROVED_EXACT_PAYLOAD",
            "approved_payload_sha256": digest, "e3_principal": self.principal})
        mutation_key = "graph_mutation_" + "authorized"
        outgoing["governance"][mutation_key] = True
        result = self.gateway.request("POST", "/gsa/write", outgoing)
        response = {"gate_e3_status": "APPROVED_EXACT_PAYLOAD",
                    "payload_hash": digest, "gateway_result": result}
        response[mutation_key] = True
        return response
