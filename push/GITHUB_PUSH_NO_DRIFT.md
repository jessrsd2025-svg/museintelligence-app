# GITHUB_PUSH_NO_DRIFT.md
# Runbook: Zero-Drift Repository Push & PR Opening (Branch PR Only, Stop Before Merge)

## 1. Parameters & Run-Time Variables
The repository owner and repository name are NOT assumed or hardcoded. They MUST be supplied at execution time as environment variables or command-line flags:
- OWNER: <OWNER> (e.g., export OWNER="my-org")
- REPO: <REPO> (e.g., export REPO="museintelligence-app")
- TARGET_BRANCH: corpus/frozen-sync-gate-e3
- BASE_BRANCH: main

Invariants Enforced:
- Canonical writes = 0 (No merge permitted)
- Read non-mutating
- Write staged-only
- PC-001 fail-closed gate
- Gate E3 human approval required prior to merge or canonical write
- GSA tokenized collateral gate locked (FAR 28.204-1)
- Prohibited operations: git merge, gh pr merge, auto-merge, git push --force

## 2. Secrets Never-Push Policy
The following patterns, files, and credentials MUST NEVER be staged or pushed:
- Environment variables: GITHUB_TOKEN, GH_TOKEN, GIT_ASKPASS, SSH_AUTH_SOCK, API keys
- Secret credential files: .env, .env.*, *.pem, *.key, id_rsa, id_ed25519, credentials.json
- Temporary session files or local history files
Before any git add command, run:
    git status --ignored
to ensure no ignored secrets are accidentally tracked.

## 3. Pre-Flight Verification & Execution Sequence

Step 1: Clone or Set Up Staging Repository
    git clone git@github.com:<OWNER>/<REPO>.git
    cd <REPO>
    git fetch origin
    git checkout -b corpus/frozen-sync-gate-e3 origin/main

Step 2: Copy Frozen Corpus Files into Working Tree
Copy the verbatim frozen corpus files into their designated directory structure:
- wiki/index.md
- papers/museintelligence-gsa-gated-provenance.md
- papers/governed-capital-mcp-data-entry.md
- wiki/read-write-data-entry-points.md
- assets/read-write-data-entry-points.svg
- mcp/read-write-data-entry.schema.json
- wiki/museintelligence-sync-gsa-contracting-ontology.md
- ontology/museintelligence-gsa-sync.jsonld
- harness/app-repo-corpus-harness.md
- harness/corpus-harness-manifest.json
- harness/run_corpus_harness.py
- research/repository-deficiencies-deep-research.md
- research/repository-deficiencies-register.json
- fixes/chatgpt-7-of-10-drift-ladder.md
- fixes/drift-ladder.patch
- tests/test_drift_ladder.py
- fixes/drift-ladder-register.json
- REPO_PUSH_PLAN.md
- push/corpus-manifest.json
- push/push_no_drift.py
- push/PR_BODY.md

Step 3: Run Zero-Drift Verifier (Dry Run Mode)
    python3 push/push_no_drift.py --manifest push/corpus-manifest.json --base-dir .
Verify all 18 files pass inspection with 0 drift and 0 missing files.

Step 4: Execute Automated Verification Tests
    python3 harness/run_corpus_harness.py
    python3 tests/test_drift_ladder.py
Both commands must exit with status 0. If any command fails, halt immediately.

Step 5: Stage and Commit (Verbatim Commit Message)
    git add -A
    git status
Confirm only the 18 frozen files and push package files are staged.
    git commit -m "chore(corpus): stage frozen corpus files [no-drift, Gate E3 pending]"

Step 6: Push Staged Branch Only (No Merge, No Force Push)
    git push -u origin corpus/frozen-sync-gate-e3

Step 7: Create GitHub Pull Request
    gh pr create --repo <OWNER>/<REPO> --head corpus/frozen-sync-gate-e3 --base main --title "chore(corpus): sync frozen corpus files (zero-drift, Gate E3 verification)" --body-file push/PR_BODY.md

Step 8: STOP - Gate E3 Hold
DO NOT MERGE. DO NOT ENABLE AUTO-MERGE.
Canonical writes remain exactly 0.
The pull request must remain open awaiting Gate E3 human review and manual sign-off.

## 4. Verification After PR Opens
1. Open PR URL printed by gh pr create.
2. Verify PR base is main and compare branch is corpus/frozen-sync-gate-e3.
3. Verify PR checks and CI pass.
4. Verify diff contains zero unexpected modifications to frozen files.
5. Confirm "Merge pull request" button is NOT clicked.

## 5. Rollback Procedure
If any drift is identified after branch push or PR creation:
1. Close PR immediately without merging:
    gh pr close <PR_NUMBER> --repo <OWNER>/<REPO> --comment "Aborting PR due to drift detection. Gate E3 fail-closed triggered."
2. Delete remote branch:
    git push origin --delete corpus/frozen-sync-gate-e3
3. Reset local workspace:
    git checkout main
    git branch -D corpus/frozen-sync-gate-e3
