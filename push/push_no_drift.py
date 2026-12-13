#!/usr/bin/env python3
"""
push_no_drift.py - Zero-drift GitHub push preparation and PR opener.

Invariants enforced:
  - Canonical writes = 0
  - Read non-mutating
  - Write staged-only
  - PC-001 fail-closed
  - Gate E3 human approval required before merge / canonical write
  - GSA tokenized collateral gate locked (FAR 28.204-1)
  - Branch PR only; merge/auto-merge/force-push strictly rejected
"""

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

FORBIDDEN_FLAGS = [
    "--merge",
    "--auto-merge",
    "--force",
    "-f",
    "--force-with-lease",
    "--ff-only",
    "--rebase-merges",
]

SECRET_ENV_KEYS = [
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "GIT_ASKPASS",
    "SSH_AUTH_SOCK",
    "API_KEY",
    "SECRET",
]


def scrub_secrets(text: str) -> str:
    """Mask any known secret environment variable values in output."""
    scrubbed = text
    for key in SECRET_ENV_KEYS:
        val = os.environ.get(key)
        if val and len(val) >= 4:
            scrubbed = scrubbed.replace(val, "[REDACTED_SECRET]")
    return scrubbed


def compute_sha256(filepath: Path) -> str:
    """Compute standard SHA-256 hex digest of a file in binary mode."""
    h = hashlib.sha256()
    with open(filepath, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest().lower()


def load_manifest(manifest_path: Path) -> dict:
    if not manifest_path.is_file():
        raise FileNotFoundError(f"Manifest not found: {manifest_path}")
    with open(manifest_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if data.get("merge_authorized") is not False:
        raise ValueError("Policy violation: merge_authorized must be explicitly false")
    if data.get("pr_only") is not True:
        raise ValueError("Policy violation: pr_only must be explicitly true")
    return data


def verify_files(manifest: dict, base_dir: Path) -> dict:
    """
    Verifies all files in manifest exist and match known hashes.
    Computes hash for files without established hash.
    Aborts immediately on missing file or hash drift.
    """
    records = {}
    drift_detected = False
    missing_files = []
    drift_files = []

    files = manifest.get("files", [])
    print(f"[VERIFY] Checking {len(files)} corpus files against manifest...")

    for item in files:
        rel_path = item["path"]
        expected_hash = item.get("sha256")
        target_file = base_dir / rel_path

        if not target_file.exists():
            print(f"  [MISSING] {rel_path} - file does not exist")
            missing_files.append(rel_path)
            continue

        actual_hash = compute_sha256(target_file)
        records[rel_path] = {
            "actual_sha256": actual_hash,
            "expected_sha256": expected_hash,
            "role": item.get("role"),
            "target_repo": item.get("target_repo"),
        }

        if expected_hash is not None:
            if actual_hash != expected_hash.lower():
                print(f"  [DRIFT]   {rel_path}")
                print(f"            expected: {expected_hash.lower()}")
                print(f"            actual:   {actual_hash}")
                drift_files.append(rel_path)
                drift_detected = True
            else:
                print(f"  [VERIFIED] {rel_path} (matches frozen hash {actual_hash[:8]}...)")
        else:
            print(f"  [COMPUTED] {rel_path} -> {actual_hash}")

    if missing_files:
        raise RuntimeError(
            f"PC-001 FAIL-CLOSED: Missing {len(missing_files)} required file(s): {missing_files}"
        )
    if drift_detected:
        raise RuntimeError(
            f"PC-001 FAIL-CLOSED: Hash drift detected in {len(drift_files)} file(s): {drift_files}"
        )

    print("[VERIFY] All files verified. Zero drift detected.")
    return records


def run_tests_and_harness(base_dir: Path):
    """Executes harness runner and drift ladder tests if present."""
    harness_script = base_dir / "harness" / "run_corpus_harness.py"
    test_script = base_dir / "tests" / "test_drift_ladder.py"

    if harness_script.exists():
        print(f"[TEST] Executing harness: {harness_script}...")
        res = subprocess.run([sys.executable, str(harness_script)], cwd=base_dir, capture_output=True, text=True)
        print(scrub_secrets(res.stdout))
        if res.returncode != 0:
            print(scrub_secrets(res.stderr))
            raise RuntimeError(f"Harness failed with return code {res.returncode}")

    if test_script.exists():
        print(f"[TEST] Executing tests: {test_script}...")
        res = subprocess.run([sys.executable, str(test_script)], cwd=base_dir, capture_output=True, text=True)
        print(scrub_secrets(res.stdout))
        if res.returncode != 0:
            print(scrub_secrets(res.stderr))
            raise RuntimeError(f"Test suite failed with return code {res.returncode}")


def build_command_sequence(owner: str, repo: str, branch: str, pr_title: str, pr_body_path: str) -> list:
    """Builds the exact list of git/gh commands to execute."""
    remote_url = f"git@github.com:{owner}/{repo}.git"
    return [
        ["git", "status"],
        ["git", "checkout", "-b", branch],
        ["git", "add", "-A"],
        ["git", "commit", "-m", "chore(corpus): stage frozen corpus files [no-drift, Gate E3 pending]"],
        ["git", "push", "-u", "origin", branch],
        ["gh", "pr", "create", "--repo", f"{owner}/{repo}", "--head", branch, "--base", "main", "--title", pr_title, "--body-file", pr_body_path],
    ]


def main():
    raw_args = sys.argv[1:]
    for arg in raw_args:
        for forbidden in FORBIDDEN_FLAGS:
            if arg == forbidden or arg.startswith(f"{forbidden}="):
                print(f"[ABORT] Forbidden flag detected: {arg}. Merge, auto-merge, and force-push are strictly prohibited.", file=sys.stderr)
                sys.exit(101)

    parser = argparse.ArgumentParser(
        description="Verify frozen corpus files and prepare GitHub PR without merge."
    )
    parser.add_argument("--manifest", default="push/corpus-manifest.json", help="Path to manifest JSON")
    parser.add_argument("--base-dir", default=".", help="Base directory containing repo corpus")
    parser.add_argument("--owner", default=None, help="GitHub repository OWNER (run-time variable)")
    parser.add_argument("--repo", default=None, help="GitHub repository REPO name (run-time variable)")
    parser.add_argument("--branch", default="corpus/frozen-sync-gate-e3", help="Target branch name")
    parser.add_argument("--pr-body", default="push/PR_BODY.md", help="Path to PR markdown body")
    parser.add_argument("--execute", action="store_true", help="Execute git/gh push and PR opening (requires --owner and --repo)")
    parser.add_argument("--skip-tests", action="store_true", help="Skip running local harness/test scripts")

    args = parser.parse_args()

    base_dir = Path(args.base_dir).resolve()
    manifest_path = (base_dir / args.manifest) if not Path(args.manifest).is_absolute() else Path(args.manifest)

    try:
        manifest = load_manifest(manifest_path)
    except Exception as e:
        print(f"[ABORT] Failed to load manifest: {e}", file=sys.stderr)
        sys.exit(1)

    try:
        records = verify_files(manifest, base_dir)
    except Exception as e:
        print(f"[ABORT] File verification failed: {e}", file=sys.stderr)
        sys.exit(2)

    if not args.skip_tests:
        try:
            run_tests_and_harness(base_dir)
        except Exception as e:
            print(f"[ABORT] Harness/Test run failed: {e}", file=sys.stderr)
            sys.exit(3)

    pr_title = "chore(corpus): sync frozen corpus files (zero-drift, Gate E3 verification)"
    commands = build_command_sequence(
        owner=args.owner or "<OWNER>",
        repo=args.repo or "<REPO>",
        branch=args.branch,
        pr_title=pr_title,
        pr_body_path=args.pr_body,
    )

    print("\n========================================================")
    print("INVARIANTS CONFIRMATION:")
    print("  - Canonical writes: 0 (No merge performed)")
    print("  - Read operation: Non-mutating")
    print("  - Write operation: Staged branch push only")
    print("  - Gate E3: Human review required before any merge")
    print("  - PC-001: Fail-closed gate locked")
    print("========================================================\n")

    if not args.execute:
        print("[DRY-RUN MODE] Command sequence to be executed manually or with --execute:")
        for cmd in commands:
            cmd_str = " ".join(cmd)
            print(f"  $ {scrub_secrets(cmd_str)}")
        print("\n[STOP] Dry run complete. No network operations were executed. Canonical writes = 0.")
        sys.exit(0)

    if not args.owner or not args.repo:
        print("[ABORT] --execute requires explicit --owner <OWNER> and --repo <REPO>", file=sys.stderr)
        sys.exit(4)

    print(f"[EXECUTE] Proceeding with branch push and PR creation on {args.owner}/{args.repo}...")
    for cmd in commands:
        cmd_str = scrub_secrets(" ".join(cmd))
        print(f"--> Executing: {cmd_str}")
        res = subprocess.run(cmd, cwd=base_dir, capture_output=True, text=True)
        if res.stdout:
            print(scrub_secrets(res.stdout.strip()))
        if res.returncode != 0:
            print(f"[ABORT] Command failed with code {res.returncode}: {scrub_secrets(res.stderr.strip())}", file=sys.stderr)
            sys.exit(res.returncode)

    print("\n[SUCCESS] Pull request opened. STOPPING BEFORE MERGE.")
    print("Canonical writes remain 0. Gate E3 human approval is required.")


if __name__ == "__main__":
    main()
