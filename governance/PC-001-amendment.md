# PC-001 Amendment — Prohibited Causal Predicate Downgrade (FAIL-CLOSED)

- **Conflict ID:** PC-001
- **Status:** APPROVED (fail-closed)
- **Approved by:** Jesse Marshall, Human Supervisor
- **Approved on:** 2026-11-28
- **Baseline:** `museintelligence-app`, commit `7855740` (agents.md added)
- **Document class:** Governance amendment (Tier 1, Human-Approved Policy)
- **Epistemic status:** SOURCE_REPORTED / GENERATED_ANALYSIS until Gate E3 human
  sign-off. The approval recorded here IS the Human Supervisor's decision.

## 1. The conflict

### 1.1 The two competing provisions

**AGENTS.md (Tier 2 governance constitution) — the downgrade instruction:**

- AGENTS.md §4, line 61 (interdiction table):
  `| PROHIBITED_CAUSAL_RELATIONSHIP | Downgrade the edge to RELATED_TO; causal predicates are prohibited (see §8). |`
- AGENTS.md §8, line 120 (provenance & data rules):
  "Unverified relationships are restricted to RELATED_TO, MENTIONED_WITH,
  SUPPORTED_BY, and QUARANTINED_AS. Causal predicates (CONTROLS, OWNS,
  FINANCES, EXECUTES_C2) are absent as relationship types (gate C2)."

**agents.md (Tier 4 runtime spec) — the blocking rule:**

- agents.md §2.5, line 118 (graph — May NEVER):
  "Execute Neo4j write queries or Cypher migrations (AGENTS.md §17); create
  CAUSAL edges; merge nodes from distinct source types; write files anywhere;
  emit non-deterministic SVG layouts or timestamps."
- agents.md §6, line 260 (six deterministic interdiction triggers):
  "PROHIBITED_CAUSAL_RELATIONSHIP (any asserted causal edge between
  claims/events is blocked)."

### 1.2 Why automatic downgrading is unsafe

A downgraded RELATED_TO could still assert a relationship the evidence does
not independently establish. Example: `Organization A CONTROLS Organization B`
downgraded to `Organization A RELATED_TO Organization B` still asserts that A
and B are related — a claim the evidence may not support. The downgrade
preserves an unsupported assertion under a different label. The fail-closed
rule below removes that path.

### 1.3 Line-number correction

ChatGPT's reconciliation package cited AGENTS.md §4 line 51, AGENTS.md §8 line
98, agents.md §6 line 199, and agents.md §2.5 line 89. Those line numbers are
incorrect. The verified line numbers (checked against the live files at commit
7855740) are AGENTS.md §4 line 61, AGENTS.md §8 line 120, agents.md §2.5 line
118, and agents.md §6 line 260. This amendment uses the verified numbers.

## 2. Authoritative amendment (fail-closed)

Effective on approval (2026-11-28), the following rule governs every
prohibited causal predicate (CONTROLS, OWNS, FINANCES, EXECUTES_C2) in
MuseIntelligence ICD203:

1. **Reject and block the original prohibited causal predicate.** Any asserted
   causal edge using a prohibited predicate is rejected at the schema,
   validation, and graph-admission layers. It is never admitted to the
   accepted graph.
2. **Do NOT automatically transform it into RELATED_TO or another accepted
   predicate.** Automatic downgrading is prohibited. No subagent, model,
   middleware, or graph-context process may convert a rejected causal
   assertion into a neutral relationship.
3. **Preserve the original assertion in the audit record.** The original
   predicate, source references, provenance, and rejection rationale are
   preserved immutably in the audit record.
4. **Route unsupported or ambiguous relationships to quarantine or pending
   human review.** The rejected assertion is quarantined
   (`data/quarantine.json`, `quarantine.md`) and flagged for human review.
5. **A neutral relationship may be independently admitted only when supported
   by its own admissible evidence and provenance.** RELATED_TO (or
   MENTIONED_WITH, SUPPORTED_BY, QUARANTINED_AS) may be admitted only as a
   separately evidenced relationship — with its own source_id,
   source_locator, and retrieval_timestamp — never as a transformation of the
   rejected causal assertion.
6. **No inference from rejection to neutrality.** No subagent, model,
   middleware, or graph-context process may infer that a rejected causal
   relationship establishes a neutral relationship.
7. **Gate C2 enforcement.** AEQUITAS Gate C2 must reject prohibited causal
   predicates at schema, validation, and graph-admission layers.
8. **Human approval does not authorise a prohibited predicate while C2
   remains in force.** A human may approve a separately evidenced neutral
   relationship; a human may not approve a prohibited causal predicate.
9. **Any change requires a formally approved governance amendment.** This
   amendment may only be changed by a new Human Supervisor-approved
   governance amendment, recorded in the Policy Conflict Register.

## 3. Audit fields (required on every PC-001 rejection)

| Field | Description |
| --- | --- |
| `conflict_id` | `PC-001` |
| `original_predicate` | The prohibited predicate asserted (CONTROLS, OWNS, FINANCES, or EXECUTES_C2) |
| `source_id` | Source of the original assertion |
| `source_locator` | Stable locator of the original assertion |
| `retrieval_timestamp` | UTC retrieval timestamp of the original assertion |
| `original_assertion_hash` | RFC 8785 canonical JSON + SHA-256 of the original assertion |
| `disposition` | `REJECTED_CAUSAL_PREDICATE` |
| `quarantine_required` | `true` |
| `human_review_required` | `true` |
| `independent_neutral_relationship_evidence` | Present only when a neutral relationship is separately admitted, with its own source_id, source_locator, and retrieval_timestamp |

## 4. Traceability — what changes where

| Location | Change |
| --- | --- |
| AGENTS.md §4 (line 61) | REPLACE the automatic downgrade instruction ("Downgrade the edge to RELATED_TO") with a reference to this amendment (fail-closed: reject and block, do not downgrade). **Not yet edited in AGENTS.md — this amendment is the approved direction; the AGENTS.md text edit is a separate, reviewable change.** |
| AGENTS.md §8 (line 120) | RETAIN the C2 permitted predicate list (RELATED_TO, MENTIONED_WITH, SUPPORTED_BY, QUARANTINED_AS) and the absence of causal predicates. No change. |
| agents.md §2.5 (line 118) | RETAIN "create CAUSAL edges" in the graph agent's May NEVER list. Add: explicitly prohibit automatic neutral substitution. **Not yet edited in agents.md — same separate change as above.** |
| agents.md §6 (line 260) | RETAIN the PROHIBITED_CAUSAL_RELATIONSHIP trigger ("any asserted causal edge between claims/events is blocked"). Align the trigger disposition with this amendment (fail-closed, quarantine, audit fields above). |
| `museintelligence/gates.py` | Enforce Gate C2 rejection of prohibited causal predicates at schema, validation, and graph-admission layers. |
| `tools/aequitas_gate_linter.py` | Enforce Gate C2 in the linter (causal predicates absent as relationship types). |
| `museintelligence/quarantine.py` | Route PC-001 rejections to `data/quarantine.json` with the audit fields in §3. |
| `tests/test_interdictions.py` | Existing interdiction tests; the acceptance suite at `tests/acceptance/deepagents/test_pc001.py` parametrises CONTROLS, OWNS, FINANCES, EXECUTES_C2 → FAIL / REJECTED_CAUSAL_PREDICATE. |

**Note on scope.** This amendment approves the fail-closed RULE. It does not
itself edit AGENTS.md or agents.md. The text edits to AGENTS.md §4 and
agents.md §2.5 / §6 are separate, reviewable changes that implement this
amendment; they must be made and verified (linter + acceptance suite) before
the amendment is marked fully implemented. Until those edits land, the
fail-closed rule in §2 above is the governing instruction, and any agent
working under AGENTS.md must follow §2 (not the AGENTS.md §4 downgrade line)
when the two conflict — the higher tier (Human-Approved Policy, Tier 1) wins.

## 5. Approval record

- **Decision:** PC-001 fail-closed amendment APPROVED.
- **Approved by:** Jesse Marshall, Human Supervisor.
- **Approved on:** 2026-11-28.
- **Approval identity:** Human Supervisor (Tier 1, Human-Approved Policy).
- **Effect:** The fail-closed rule in §2 governs from approval. PC-001 remains
  recorded as RESOLVED (amendment approved) in the Policy Conflict Register;
  it is marked fully implemented only when the §4 traceability edits land and
  the acceptance suite passes.

## Sources

- `SRC-APP-AGENTS-2026-11-25` — AGENTS.md @ 01d10f8 (Tier 2 constitution), §4 line 61, §8 line 120 (verified 2026-11-28).
- `SRC-APP-SPEC-2026-11-25` — agents.md @ 7855740 (Tier 4 runtime spec), §2.5 line 118, §6 line 260 (verified 2026-11-28).
- `SRC-CHATGPT-RECONCILIATION-2026-11-28` — ChatGPT, "MuseIntelligence — Final AGENTS.md Governance Reconciliation Package", chat https://chatgpt.com/c/6b0ae8e5-e2f8-83e9-b92e-2156ae41e8dc (Deliverable A, PC-001 formal amendment; line numbers corrected per §1.3).
- `SRC-REGISTER-2026-11-28` — governance/policy_conflict_register.md (PC-001 entry).
