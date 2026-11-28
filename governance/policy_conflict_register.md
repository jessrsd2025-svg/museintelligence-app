# Policy Conflict Register — MuseIntelligence ICD203

- **Document class:** Governance register (Tier 1, Human-Approved Policy)
- **Location:** `governance/policy_conflict_register.md`
- **Baseline:** `museintelligence-app`, commit `7855740` (agents.md added)
- **Maintained by:** Human Supervisor (Jesse Marshall). No agent may close a
  policy conflict simply because it generated a proposed resolution. Every
  resolution records the conflict ID, source document and section, exact
  competing language, existing policy precedent, technical impact, proposed
  resolution, human decision, approval identity and timestamp, updated
  document version, and associated test evidence.
- **Epistemic status:** SOURCE_REPORTED / GENERATED_ANALYSIS until Gate E3.
  The APPROVED / RESOLVED statuses recorded here ARE Human Supervisor
  decisions (Jesse Marshall, 2026-11-28). Everything else is a proposal
  awaiting implementation and verification.

## Change-control rule

No agent closes a policy conflict. A conflict is closed only when the Human
Supervisor approves a disposition and the approval (identity + timestamp) is
recorded in this register. An interim disposition (e.g. FAIL_CLOSED) governs
until the Human Supervisor approves a final disposition.

## Register

### PC-001 — Causal predicate downgrade vs predicate absence

- **Status:** APPROVED (fail-closed). Amendment approved by the Human
  Supervisor, 2026-11-28. Fully implemented only when the §4 traceability
  edits land and the acceptance suite passes (see below).
- **Subject:** AGENTS.md §4 (downgrade) vs AGENTS.md §8 / agents.md §6.3 /
  agents.md §8.1 Gate C2 (absent).
- **Competing provisions:**
  - AGENTS.md §4, line 61: "Downgrade the edge to RELATED_TO; causal
    predicates are prohibited (see §8)."
  - AGENTS.md §8, line 120: "Unverified relationships are restricted to
    RELATED_TO, MENTIONED_WITH, SUPPORTED_BY, and QUARANTINED_AS. Causal
    predicates (CONTROLS, OWNS, FINANCES, EXECUTES_C2) are absent as
    relationship types (gate C2)."
  - agents.md §2.5, line 118: graph agent "May NEVER ... create CAUSAL
    edges."
  - agents.md §6, line 260: PROHIBITED_CAUSAL_RELATIONSHIP — "any asserted
    causal edge between claims/events is blocked."
- **Governing constraints:** Human adjudication; existing causal restrictions
  (Gate C2); no silent epistemic upgrade.
- **Interim disposition:** FAIL-CLOSED.
- **Approved disposition:** Reject and block the original prohibited causal
  predicate; do NOT automatically transform it into RELATED_TO or another
  accepted predicate; preserve the original assertion, source references,
  provenance and rejection rationale in the audit record; route unsupported /
  ambiguous relationships to quarantine or pending human review; a neutral
  relationship may be independently admitted only when supported by its own
  admissible evidence and provenance; AEQUITAS Gate C2 rejects prohibited
  causal predicates at schema, validation and graph-admission layers.
  Full text: `governance/PC-001-amendment.md`.
- **Affected artifacts:** AGENTS.md (§4, §8), agents.md (§2.5, §6),
  `museintelligence/gates.py`, `tools/aequitas_gate_linter.py`,
  `museintelligence/quarantine.py`, `tests/test_interdictions.py`,
  `tests/acceptance/deepagents/test_pc001.py`.
- **Approval authority:** Human Supervisor.
- **Approval:** Jesse Marshall, 2026-11-28. Amendment:
  `governance/PC-001-amendment.md`.
- **Implementation:** PENDING. The AGENTS.md §4 text edit (replace the
  automatic downgrade instruction) and the agents.md §2.5 / §6 alignment
  edits are separate, reviewable changes. Until they land, the fail-closed
  rule in the amendment governs (Tier 1 wins over the AGENTS.md §4 line).
- **Line-number correction:** ChatGPT's package cited AGENTS.md §4 line 51,
  §8 line 98, agents.md §6 line 199, §2.5 line 89. Verified line numbers are
  AGENTS.md §4 line 61, §8 line 120, agents.md §2.5 line 118, §6 line 260.

### PC-002 — WordPress post count: 577 vs 580

- **Status:** OPEN — validate and label.
- **Subject:** Historical vs current snapshot labels for the governed corpus.
- **Conflict:** `docs/wordpress-posts.md` holds the 577-post scrape
  (2023-12-22–2026-11-25, retrieval 2026-11-25T18:01:10Z). The companion
  `museintelligence-library` was re-scraped 2026-11-27 and is at 580 posts
  (retrieval 2026-11-27T16:42:05Z). AGENTS.md §15 and agents.md §7 reference
  both counts in different places.
- **Interim disposition:** Label explicitly. 577 is the app-repo scrape
  snapshot (2026-11-25); 580 is the current library corpus (2026-11-27).
  Do not present 577 as the current count.
- **Affected artifacts:** AGENTS.md (§15), agents.md (§7),
  `docs/wordpress-posts.md`, `museintelligence-library`.
- **Approval authority:** Human Supervisor.
- **Next step:** Correct historical/current snapshot labels in AGENTS.md §15
  and agents.md §7; the next library re-scrape (after Jesse publishes post
  18272) will capture 18272 + 18325 + 18327 (583 posts).

### PC-003 — Deep Agents version: 0.7.41 inspection vs >=0.7.42 minimum

- **Status:** RESOLVED by the 0.7.42 baseline update (2026-11-28).
- **Subject:** Harness version and pin consistency.
- **Conflict (as recorded before resolution):** agents.md §1.4 states a
  minimum Deep Agents version of `>=0.7.42` (live HEAD `575b6d92`,
  2026-11-28T08:14:57Z, raised the minimum), while §1 and §8 still list the
  pin candidate `87f6080d9f3375e0b41aa07a71ce0a8f1027dd9a` from the 0.7.41
  inspection. The pin candidate is a verified commit, not the current HEAD.
- **Resolution:** Baseline updated to Deep Agents **0.7.42** (released
  2026-11-26; release commit
  `bbda2294c784600b507551eb7858d42de44b75d8`, verified via the GitHub
  connector list_commits, commit date 2026-11-26T06:04:49Z, message
  "release(deepagents): 0.7.42 (#8008)"). Baseline and minimum now agree:
  baseline 0.7.42, minimum `>=0.7.42`, pin candidate
  `bbda2294c784600b507551eb7858d42de44b75d8`. The old pin candidate
  `87f6080d…` (a Nov 26 commit "fix(talon): keep MCP status tool schema
  stable across reloads (#8022)") is NOT the 0.7.42 release commit and is
  superseded as the baseline pin. The 0.7.41 inspection is now historical;
  0.7.41 was released 2026-11-20 (release commit 5568767). 0.7.42 changes
  are bug fixes only (glob interrupt propagation #7820; lone surrogates to
  U+FFFD #7972; removed Baseten Nemotron 3 Ultra model ID #8011; dependency
  bumps) — they do not change the governance mechanisms, the five-agent
  registry, or the middleware.
- **Remaining obligation:** The new pin candidate
  `bbda2294c784600b507551eb7858d42de44b75d8` is a CANDIDATE, not yet approved
  for install. It MUST be re-verified via TOOL-GH-01 (pin_commit_sha /
  verify_ref) at Gate A3 before the harness is installed. Do NOT present it
  as an applied pin.
- **Affected artifacts:** agents.md (§1, §1.4, §8 — NOT rewritten; the
  baseline update lives in the new governance/ files and the road map),
  `agents/registry.yaml` (harness baseline + pin),
  `tests/acceptance/deepagents/test_runtime_pinning.py` (DEP-001–DEP-007).
- **Approval authority:** Human Supervisor.
- **Resolved by:** Deep Agents 0.7.42 baseline update, approved by Jesse
  Marshall (Human Supervisor), 2026-11-28. Source:
  `~/workspace/notes/deepagents-0.7.42-reconciliation.md`.

### PC-004 — FilesystemPermission scope and gate read access

- **Status:** OPEN — security review required.
- **Subject:** Tool permissions vs prompt instructions (least privilege).
- **Conflict:** FilesystemPermission governs built-in filesystem tools only;
  it does NOT govern custom tools, MCP tools, or sandbox execute calls. The
  gate agent's broad `/**` read access (agents.md §2.6, registry) needs an
  explicit security review.
- **Interim disposition:** Least privilege. Enforce permissions at the tool
  and backend layers (not prompts): no Neo4j write credentials to analytical
  agents; no wallet signing or CCIP execution; remove delete-capable tools;
  use read-only filesystem/backend configuration; separate analytical from
  privileged execution credentials; validate permissions at the dispatch
  gateway. Test PolicyWrapper and sandbox separately.
- **Affected artifacts:** agents.md (§2.6, §4.2), `agents/registry.yaml`
  (gate read_paths), `agents/contracts/gate.yaml`,
  `tests/acceptance/deepagents/test_permissions.py`.
- **Approval authority:** Human Supervisor.
- **Next step:** Security review of the gate agent's `/**` read access;
  narrow it to the smallest necessary allowlist; test that sandbox execute
  cannot access the host or invoke arbitrary commands.

### PC-005 — Provenance for generated outputs

- **Status:** OPEN — validate.
- **Subject:** Every tool result requires provenance, including generated outputs.
- **Conflict:** Source provenance (source_id, source_locator,
  retrieval_timestamp) applies to source objects. Generated artifacts have
  their own lineage (artifact ID, parent source refs, generation timestamp,
  model/agent identity, transformation lineage, GENERATED_ANALYSIS
  classification). The two must not be conflated.
- **Interim disposition:** Distinguish source provenance from generated
  artifact lineage. Generated artifacts carry their own artifact ID, parent
  source refs, generation timestamp, model/agent identity, transformation
  lineage, and GENERATED_ANALYSIS classification. Never manufacture source
  attribution to satisfy the provenance triad.
- **Affected artifacts:** agents.md (§6), `museintelligence/provenance.py`,
  `tests/acceptance/deepagents/test_provenance.py`.
- **Approval authority:** Human Supervisor.

### PC-006 — Five-role vs six-agent registry (five-vs-six)

- **Status:** RESOLVED — five canonical agents CONFIRMED.
- **Subject:** The new spec (agents.md) defines five executable subagents
  (ingest, research, graph, gate, render). The earlier architecture defines
  six specialized contracts (primary_source_researcher, graph_context_reader,
  chainlink_observer, provenance_auditor, contradiction_analyst,
  adversarial_critic).
- **Resolution (APPROVED):** The canonical registry is exactly FIVE
  executable subagents. The six specialist roles are responsibility mappings
  within the five contracts (primary_source_researcher → ingest;
  graph_context_reader → graph; chainlink_observer → research;
  provenance_auditor → gate + ProvenanceMiddleware; contradiction_analyst →
  research + gate; adversarial_critic → gate). No separate render (Act)
  specialist is created; rendering stays a parent-gated Act contract.
- **Affected artifacts:** agents.md (§2), `agents/registry.yaml`,
  `agents/contracts/*.yaml`.
- **Approval authority:** Human Supervisor.
- **Approval:** Jesse Marshall, 2026-11-28. Canonical registry: five agents.
- **Note on numbering:** ChatGPT's reconciliation package reused the label
  PC-006 for the inventory-drift conflict. To avoid conflating the two, the
  inventory-drift conflict is recorded here as PC-009 (below). PC-006 in
  this register is the five-vs-six conflict, now RESOLVED.

### PC-007 — Qwen model pin candidate awaiting human approval

- **Status:** OPEN — preserve unapproved status.
- **Subject:** Model pin (Qwen/Qwen2.5-7B-Instruct).
- **Conflict:** The pin candidate
  `a09a35458c702b33eeacc393d103063234e8bc28` (Hugging Face API, verified
  2026-11-28, current main revision, stable since 2025-01-12) is NOT
  applied. The app loads the model only at a pinned 40-hex SHA.
- **Interim disposition:** Preserve UNAPPLIED status. Do not pin the Qwen
  SHA or otherwise apply a release-blocking change without the Human
  Supervisor's approval. D2/E3 manual sign-off is the Human Supervisor's
  by design.
- **Affected artifacts:** agents.md (§1.4, §8.2 check 2),
  `agents/registry.yaml` (model pin), `config.example.yaml`,
  `museintelligence/model.py`.
- **Approval authority:** Human Supervisor.
- **Next step:** Jesse's approval as Human Supervisor (plus D2/E3 manual
  sign-off) before the pin is applied.

### PC-008 — Middleware and child-agent enforcement

- **Status:** OPEN — verify actual compiled graphs and tool-call paths.
- **Subject:** Middleware defaults vs mandatory controls (explicit configuration).
- **Conflict:** Deep Agents runtime defaults do not necessarily implement
  governance requirements. TodoListMiddleware is opt-in (since 0.7.0);
  isolated subagent specs do NOT inherit the parent's middleware list.
- **Interim disposition:** Explicit configuration. TodoListMiddleware only
  when planning is enabled; every isolated subagent spec explicitly binds
  ProvenanceMiddleware + AequitasGateMiddleware; validate the actual
  middleware stack at startup; fail startup if a mandatory governance
  component is missing. Middleware slot numbering: canonical assembly order
  is TodoList #7, Provenance #8, AequitasGate #9, Neo4jContext #10
  (agents.md §3.2); agents.md §3.3–§3.5 headings read #8/#7/#9 — the §3.2
  order is canonical.
- **Affected artifacts:** agents.md (§3), `agents/registry.yaml`
  (middleware assembly), `tests/acceptance/deepagents/test_middleware.py`
  (MW-001–MW-008).
- **Approval authority:** Human Supervisor.

### PC-009 — 39-file inventory vs current repository contents (inventory drift)

- **Status:** OPEN — generate current manifest from GitHub.
- **Subject:** Historical 39-file baseline vs newer repository contents.
- **Conflict:** agents.md §7 anchors to the 39-file baseline at commit
  `01d10f8`. The repo has since moved: HEAD `ce4a92d` (40 files, added the
  post-quantum SVG at `9b3b525`), plus agents.md itself (commit `7855740`)
  and the road-map SVG. The 39-file inventory is a historical snapshot, not
  the current manifest.
- **Interim disposition:** Preserve the 39-file inventory as a historical
  snapshot (do not silently update it). Generate the current manifest from
  the actual GitHub tree when a current inventory is needed.
- **Affected artifacts:** agents.md (§7), `agents/registry.yaml`
  (baseline_commit), `docs/repository-mcp-roadmap.svg`.
- **Approval authority:** Human Supervisor.
- **Note on numbering:** ChatGPT's reconciliation package labelled this
  conflict PC-006. This register renumbers it PC-009 to avoid conflating it
  with the five-vs-six PC-006 (above, RESOLVED).

## Resolved / approved summary

| ID | Subject | Status | Decided by | Date |
| --- | --- | --- | --- | --- |
| PC-001 | Causal downgrade vs absence | APPROVED (fail-closed) | Jesse Marshall | 2026-11-28 |
| PC-003 | 0.7.41 vs >=0.7.42 pin | RESOLVED (0.7.42 baseline) | Jesse Marshall | 2026-11-28 |
| PC-006 | Five-vs-six agents | RESOLVED (five confirmed) | Jesse Marshall | 2026-11-28 |

## Open summary

| ID | Subject | Status |
| --- | --- | --- |
| PC-002 | 577 vs 580 posts | OPEN |
| PC-004 | FilesystemPermission scope / gate read | OPEN |
| PC-005 | Provenance for generated outputs | OPEN |
| PC-007 | Qwen pin unapplied | OPEN |
| PC-008 | Middleware / child-agent enforcement | OPEN |
| PC-009 | 39-file inventory vs current manifest | OPEN |

## Sources

- `SRC-APP-AGENTS-2026-11-25` — AGENTS.md @ 01d10f8 (Tier 2 constitution).
- `SRC-APP-SPEC-2026-11-25` — agents.md @ 7855740 (Tier 4 runtime spec).
- `SRC-CHATGPT-RECONCILIATION-2026-11-28` — ChatGPT, "MuseIntelligence —
  Final AGENTS.md Governance Reconciliation Package", chat
  https://chatgpt.com/c/6b0ae8e5-e2f8-83e9-b92e-2156ae41e8dc (PC-001–PC-008;
  PC-006 renumbered to PC-009 for inventory drift per the note above;
  line numbers corrected per governance/PC-001-amendment.md §1.3).
- `SRC-REGISTER-2026-11-28` — this register (governance/policy_conflict_register.md).
