#!/usr/bin/env python3
"""Read-only archive checkout. Deployment is unavailable in this candidate."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import urllib.request
import zipfile
from pathlib import Path

CHECKOUT_ENV = ("GITHUB_OWNER", "GITHUB_REPO", "GITHUB_BRANCH", "GITHUB_TOKEN")



def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def require_env(keys: tuple[str, ...]) -> dict[str, str]:
    missing = [k for k in keys if not os.environ.get(k, "").strip()]
    if missing:
        raise RuntimeError(f"FAIL_CLOSED: missing required env vars: {', '.join(missing)}")
    return {k: os.environ[k].strip() for k in keys}


def safe_extract_zip(zip_path: Path, dest_dir: Path, strip_top_dir: bool = True) -> dict[str, str]:
    dest_resolved = dest_dir.resolve()
    dest_resolved.mkdir(parents=True, exist_ok=True)
    hashes: dict[str, str] = {}
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            name = info.filename
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"SYMLINK_REJECTED: {name}")
            if name.startswith(("/", "\\")) or ":" in name.split("/")[0]:
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}")
            parts = Path(name).parts
            if any(p == ".." for p in parts):
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}")
            rel_parts = parts[1:] if (strip_top_dir and len(parts) > 1) else parts
            if not rel_parts or info.is_dir():
                continue
            target = (dest_resolved / Path(*rel_parts)).resolve()
            try:
                target.relative_to(dest_resolved)
            except ValueError as exc:
                raise ValueError(f"PATH_TRAVERSAL_REJECTED: {name}") from exc
            target.parent.mkdir(parents=True, exist_ok=True)
            data = zf.read(info)
            target.write_bytes(data)
            hashes[target.relative_to(dest_resolved).as_posix()] = sha256_bytes(data)
    return dict(sorted(hashes.items()))


def api_json(url: str, token: str) -> dict:
    req = urllib.request.Request(
        url,
        method="GET",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "veritas-zip-api/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def checkout_zipball(dest_dir: Path) -> dict:
    env = require_env(CHECKOUT_ENV)
    base = f"https://api.github.com/repos/{env['GITHUB_OWNER']}/{env['GITHUB_REPO']}"
    commit = api_json(f"{base}/commits/{env['GITHUB_BRANCH']}", env["GITHUB_TOKEN"])
    commit_sha = commit["sha"]
    req = urllib.request.Request(
        f"{base}/zipball/{commit_sha}",
        headers={
            "Authorization": f"Bearer {env['GITHUB_TOKEN']}",
            "Accept": "application/vnd.github+json",
            "User-Agent": "veritas-zip-api/1.0",
        },
    )
    archive = dest_dir.parent / f"{env['GITHUB_REPO']}_{commit_sha[:12]}.zip"
    archive.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(req, timeout=60) as resp:
        archive.write_bytes(resp.read())
    extracted = safe_extract_zip(archive, dest_dir, strip_top_dir=True)
    return {
        "commit_sha": commit_sha,
        "archive_sha256": sha256_bytes(archive.read_bytes()),
        "extracted_count": len(extracted),
    }


def deploy_site_dir(site_dir: Path, confirm_push: bool) -> dict:
    # Compatibility with the original interface, without a write path.
    raise RuntimeError("Deployment excluded from the local review package.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="GitHub ZIP/API checkout only.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    p_co = sub.add_parser("checkout")
    p_co.add_argument("--dest", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        out = checkout_zipball(args.dest)
        print(json.dumps(out, indent=2, sort_keys=True))
        return 0
    except Exception as exc:
        print(f"GITHUB_ZIP_API_ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
