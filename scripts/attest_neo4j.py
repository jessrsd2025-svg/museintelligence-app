from __future__ import annotations

import argparse
from collections import defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
from typing import Any

from gates.gate_b2 import FORBIDDEN_CAUSAL_PREDICATES, sha256_canonical
from gates.gate_e3 import sign_hmac


def check_case_collisions(root: Path) -> list[list[str]]:
    seen: dict[str, list[str]] = defaultdict(list)
    for path in root.rglob("*"):
        if ".git" in path.parts:
            continue
        rel = path.relative_to(root).as_posix()
        seen[rel.lower()].append(rel)
    return [paths for paths in seen.values() if len(paths) > 1]


def build_library_manifest(library_dir: Path) -> dict[str, Any]:
    entries: dict[str, str] = {}
    for file_path in sorted(p for p in library_dir.rglob("*") if p.is_file()):
        rel = file_path.relative_to(library_dir).as_posix()
        digest = hashlib.sha256(file_path.read_bytes()).hexdigest()
        entries[rel] = digest
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "file_count": len(entries),
        "manifest_sha256": sha256_canonical(entries),
        "files": entries,
    }


def query_live_neo4j(uri: str, user: str, password: str) -> dict[str, Any]:
    from neo4j import GraphDatabase  # Optional dependency only needed when querying live Neo4j

    driver = GraphDatabase.driver(uri, auth=(user, password))
    try:
        with driver.session() as session:
            nodes = session.run("MATCH (n) RETURN count(n) AS c").single()["c"]
            edges = session.run("MATCH ()-[r]->() RETURN count(r) AS c").single()["c"]
            rel_types = [r["t"] for r in session.run("CALL db.relationshipTypes() YIELD relationshipType AS t RETURN t")]
            constraints = [
                r["name"] for r in session.run("SHOW CONSTRAINTS YIELD name RETURN name")
            ]
    finally:
        driver.close()

    causal_found = sorted(set(r.upper() for r in rel_types) & FORBIDDEN_CAUSAL_PREDICATES)
    return {
        "node_count": int(nodes),
        "relationship_count": int(edges),
        "relationship_types": sorted(rel_types),
        "causal_predicates_found": causal_found,
        "pc001_clean": len(causal_found) == 0,
        "constraints": sorted(constraints),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="MuseIntelligence repo hygiene, SHA-256 manifest & Neo4j attestation")
    parser.add_argument("--repo-root", type=Path, default=Path("."))
    parser.add_argument("--library-dir", type=Path, default=None)
    parser.add_argument("--manifest-out", type=Path, default=Path("library_manifest.sha256.json"))
    parser.add_argument("--neo4j-uri", type=str, default=None)
    parser.add_argument("--neo4j-user", type=str, default="neo4j")
    parser.add_argument("--neo4j-password", type=str, default="")
    parser.add_argument("--attestation-out", type=Path, default=Path("attestations/neo4j_live_attestation.json"))
    parser.add_argument("--signing-secret", type=str, default="")
    args = parser.parse_args()

    collisions = check_case_collisions(args.repo_root)
    if collisions:
        print(f"CASE COLLISIONS DETECTED: {json.dumps(collisions)}", file=sys.stderr)
        return 1

    if args.library_dir is not None:
        manifest = build_library_manifest(args.library_dir)
        args.manifest_out.parent.mkdir(parents=True, exist_ok=True)
        args.manifest_out.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote library manifest ({manifest['file_count']} files): {args.manifest_out}")

    if args.neo4j_uri is not None:
        stats = query_live_neo4j(args.neo4j_uri, args.neo4j_user, args.neo4j_password)
        payload = {
            "attested_at": datetime.now(timezone.utc).isoformat(),
            "keyphrase": "MUSE_ATTESTED_GRAPH_ONE_TWIN_GATE_E3",
            "graph_mutation_policy": "APPEND_ONLY_PC001_STRICT",
            "embedding_policy": "RETRIEVAL_ONLY",
            "model_pin_policy": "UNPINNED_BY_OWNER_INTENT",
            **stats,
        }
        payload["content_sha256"] = sha256_canonical(payload)
        if args.signing_secret:
            payload["owner_hmac_signature"] = sign_hmac(args.signing_secret, payload["content_sha256"])
        args.attestation_out.parent.mkdir(parents=True, exist_ok=True)
        args.attestation_out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote live Neo4j attestation: {args.attestation_out}")
        if not stats["pc001_clean"]:
            print(f"PC-001 VIOLATION: causal predicates found: {stats['causal_predicates_found']}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
