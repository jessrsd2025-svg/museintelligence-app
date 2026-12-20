# MuseIntelligence ICD203

A reading-room and governance app for the LIBERTAS // VERITAS //
AEQUITAS system. It ingests documents and shared AI conversations,
renders them as a browsable markdown wiki/index, and governs every
claim with provenance, epistemic tags, and the 18-gate acceptance
checklist. Nothing in the app is presented as settled fact unless a
human has reviewed its source.

This repository is the working v1 of the app specified in
[the MuseIntelligence ICD203 Gemini app-creation specification](../muse-intelligence-icd203-gemini-renderings.md)
(Renderings.md, ICD203 canonical format). All claims in the app are
SOURCE_REPORTED (or GENERATED_ANALYSIS) until a human reviews the
source. The app never assigns VERIFIED_FACT on its own.

See [ROADMAP.md](ROADMAP.md) for the project roadmap — what's done, what's in progress, and what's next.

## Intelligence Without Dependency

**Your Models. Your Data. Your Infrastructure.**

MuseIntelligence, developed under Renderings of Strategic Dynamics, is
being designed to help organizations combine customer-controlled
open-weight AI with selective, authorized frontier-model collaboration.
The goal is to preserve organizational control of data, credentials,
infrastructure, and deployment decisions without depending on a single
AI provider.

### Opt in. Bring your workflow. Walk away with your own plug-in.

The proposed customer-generated package consists of:

- `call-for-tools.json` — organization-specific capability requirements
  and tool declarations.
- `skills.md` — personalized workflows, agent responsibilities, and
  authorization boundaries.
- A portable MCP bundle — candidate integration artifacts, configuration
  templates, and verification requirements.

### From isolated intelligence to governed collaboration

- **AI sovereignty:** customer-controlled models, private data custody,
  and provider-independent workflow state.
- **Throughput:** local processing for routine extraction, retrieval, and
  classification, with selective frontier-model assistance where authorized.
- **Secure exchange:** controlled manual transfer for genuinely air-gapped
  environments, or an approved network-connected gateway for isolated
  but connected environments. Automated live connectivity is not an
  air gap.
- **Digital twins and Muse:** versioned enterprise, contract, milestone,
  and workflow shadows for pre-flight validation and independent review;
  never autonomous signers or human commitment authorities.
- **Operational continuity:** capability discovery, durable execution
  receipts, and governed recovery across model transitions (proposed
  ACC-001 through ACC-003 controls).

### Designed for federal procurement and regulated enterprises

The proposed architecture addresses interoperability challenges for
contracting firms and regulated organizations using heterogeneous
technology environments. Collaboration with government officials would
use designated, authorized communication channels, subject to the
customer's contract, security policy, and human approval requirements.
No automatic installation or access to government or customer systems
is implied.

**Proof over prose:** green CI is not acceptance; connectivity is not
authorization; a digital twin is not a surrogate signer. PC-001 remains
fail-closed, prohibited relationships are rejected and quarantined
without downgrade, and final runtime Gate E3 installation remains deferred.

**Development status:** architecture and candidate plug-in development
are underway. Functional acceptance remains on HOLD. The proposed
interoperability, throughput, isolation, and continuity capabilities
require implementation and independent verification. No federal
compliance certification, production readiness, market exclusivity,
or guaranteed connectivity is claimed.

**Bring your models. Keep your data. Collaborate through governed
interfaces. Retain human authority.**

## Quickstart

Python 3.10+; the core runs on the standard library alone.

```sh
# Start the web UI (http://127.0.0.1:8000/)
python3 -m museintelligence --serve

# Run the 18-gate checklist over a directory
python3 -m museintelligence --check .

# Run the tests
python3 -m unittest discover -s tests -v
```

## What it does

- **Ingest** (`museintelligence/ingest.py`) — accepts `.md`, `.txt`
  and `.json` sources. Every source is registered with a source_id,
  a stable source_locator, and a UTC retrieval_timestamp; anything
  missing one of the three is refused as INCOMPLETE_PROVENANCE.
  PDF text extraction is not implemented yet: `.pdf` is refused
  with a clear message.
- **Render** (`museintelligence/render.py`) — builds a markdown
  wiki/index in the Renderings.md canonical format: source block,
  provenance guards, index with anchors, governed sections, entity
  index, links, rendering notes.
- **Provenance** (`museintelligence/provenance.py`) — the source
  registry plus SHA-256 digests of canonical (RFC 8785-style)
  content.
- **Quarantine** (`museintelligence/quarantine.py`) — the store and
  view for non-evidentiary claims. The seeded example is the
  RubyGems finding, claim `CLAIM-RUBYGEMS-AI-SWARM-2026`, shown
  with its provenance and human review required before any
  promotion — never as settled fact.
- **Gates** (`museintelligence/gates.py`) — runs the 18-gate
  acceptance checklist (`tools/aequitas_gate_linter.py`) and reports
  PASS / FAIL / MANUAL per gate. D2 and E3 are MANUAL by design.
- **Market** (`museintelligence/market.py`) — validates
  market-sentiment envelopes against
  `templates/06_market_sentiment_envelope.json` with the
  SENTIMENT_ONLY guard: implied probabilities are sentiment only,
  `graph_mutation_authorized` is false, `human_review_required`
  is true, `confidence_weight` is 0.0.
- **GitHub** (`museintelligence/github.py`) — TOOL-GH-01
  (`tools/github_call.py`): pin a ref to a commit SHA, verify the
  ref, fetch bytes at that SHA, hash. Branch names are refused.
  Commit SHA is the anchor; branch names are not.
- **Model** (`museintelligence/model.py`) — lazy backend for the
  open-source model (see below).

## Repository MCP map

The repository is reached through the Model Context Protocol (MCP):
an agent (Muse) calls the MCP server, which routes the request to the
repository. Every file is reached through that path, and every access
is governed by the AEQUITAS gates, TOOL-GH-01 (commit-SHA pinning),
TOOL-MKT-01 (SENTIMENT_ONLY), the six interdiction triggers, and the
provenance registry.

![MuseIntelligence — Post-Quantum Repository MCP Architecture Map](docs/jessrsd-post-quantum-repository-mcp-map.svg)

The map above is the post-quantum view (39 files @ commit `01d10f8`):
"Dark Quantum-Lattice Theater" — cyan ML-KEM-768 transport, violet
ML-DSA-65 / SLH-DSA signatures, amber HNDL boundary, emerald verified
reality. `[PQC-TARGET]` overlays are target architecture;
`[VERIFIED @01d10f8]` is the existing repo state.

Maps in `docs/`:

- [repository-mcp-map.svg](docs/repository-mcp-map.svg) — the base
  topology map (33 files @ `9a70e91`): Agent → MCP → Repository, 10
  module columns, governance band.
- [jessrsd-repository-mcp-map.svg](docs/jessrsd-repository-mcp-map.svg) —
  the dark theater restyle (35 files @ `1ff8027`).
- [jessrsd-post-quantum-repository-mcp-map.svg](docs/jessrsd-post-quantum-repository-mcp-map.svg) —
  the post-quantum map (39 files @ `01d10f8`), shown above.
- [repository-mcp-map-gemini-review.md](docs/repository-mcp-map-gemini-review.md) —
  Gemini 4 Hydrogen's architecture review of the base map, with an
  accuracy note (Gemini said 14 gates; the checklist has 18).
- [repository-mcp-roadmap.svg](docs/repository-mcp-roadmap.svg) —
  the time-ordered road map (39 files @ `01d10f8`), shown below.

## Repository MCP road map

The road map is the time-ordered view of the repository and its MCP
access path, built from [agents.md](agents.md) — the Tier 4 runtime
spec for LangChain Deep Agents — and ChatGPT's Governance
Reconciliation Plan, as reconciled by the Human Supervisor. It runs
the four-phase reconciliation spine: P1 Governance reconciliation
(NOW, priority 1 — freeze the ICD-203 baseline, reconcile the
five-agent registry, resolve PC-001, human sign-off), P2 Runtime
hardening (pin Deep Agents 0.7.42 — candidate bbda2294, re-verify
via TOOL-GH-01 — explicit middleware, isolated execution, remove
destructive capabilities), P3 AEQUITAS integration (provenance
validation, all six interdictions, quarantine routing, read-only
Neo4j, Chainlink observation), P4 Acceptance and deployment
(security/governance tests, human-approved production-readiness
decision). Across three lanes (repo & milestones, the five-agent
registry & middleware, MCP access & quarantine), with a
governance/conflict zone for the Policy Conflict Register (PC-001
through PC-009; PC-001 approved fail-closed, PC-003 and PC-006
resolved), the three control planes, and the five invariants. All 39
files @ `01d10f8` are named explicitly. The GCP §17 / Workspace
compliance markers are 2027-01-01, 2027-02-01, and 2027-04-01.

![MuseIntelligence — Repository MCP Road Map](docs/repository-mcp-roadmap.svg)

The road map above is the revised version, designed by Gemini 4
Hydrogen in Google AI Studio from [agents.md](agents.md) and
ChatGPT's Governance Reconciliation Plan, then reconciled to the
Human Supervisor's decisions: the canonical registry is FIVE
executable subagents (ingest, research, graph, gate, render) — the
six specialist roles (primary_source_researcher, graph_context_reader,
chainlink_observer, provenance_auditor, contradiction_analyst,
adversarial_critic) are responsibility mappings within those five
contracts — and PC-001 is APPROVED fail-closed (PC-006 resolved to
five agents). It replaces the first version (four delivery phases:
Built / Publish / Model & Ingestion / Graph-Neo4j; 32 of 39 files
named), which is preserved in the repository history.

## Post-quantum encryption

Great news for the transport layer: the two paths this app reaches
you through — Google Chrome and Cloudflare — already speak
post-quantum encryption.

- **Google Chrome** negotiates the hybrid key exchange
  `X25519MLKEM768` by default for TLS 1.3 (Chrome 131, November
  2024; a draft Kyber hybrid shipped in Chrome 124). The
  post-quantum half is ML-KEM-768, the key-encapsulation mechanism
  standardized by NIST as **FIPS 203** (13 August 2024).
- **Cloudflare** negotiates the same hybrid ML-KEM key exchange
  across its network — about 70% of browser traffic reaching
  Cloudflare already uses it — and targets full post-quantum
  security (encryption *and* authentication) by 2029.

That is the transport the MuseIntelligence PWA rides on (GitHub
Pages now; Cloudflare Pages next): every session between the
browser and the app is agreed with a key exchange no known quantum
algorithm can break efficiently. This is what makes the system
ready, at the transport layer, for agentic financial trading and
transactions — the market-signal observation (TOOL-MKT-01,
SENTIMENT_ONLY) and the Chainlink oracle eye travel over
post-quantum-encrypted channels.

Scope, stated plainly: post-quantum *key exchange* (encryption)
is what is live here. Post-quantum *authentication* — replacing
the classical ECDSA/RSA signatures with ML-DSA (FIPS 204) — is
the remaining migration; Cloudflare targets 2029 for it, and the
classical signatures are still in use today. This section is
SOURCE_REPORTED from the Chrome and Cloudflare public statements;
it is not a VERIFIED_FACT claim about any live connection — check
a live session's negotiated group in the browser's security panel.

It matters most where the money is moving. Stablecoins — digital
tokens pegged to the U.S. dollar, redeemable on demand at par —
now carry over $300 billion in supply (about $308 billion in
August 2026, per DefiLlama), up nearly 12x from $27 billion at
the end of 2020, with Citi projecting $1.9 trillion by 2030. The
GENIUS Act (signed July 18, 2025; effective January 18, 2027)
gives them the first comprehensive federal framework: 100% reserve
backing, daily redemption at par, monthly attestations. Every
stablecoin trade, transfer, and settlement instruction travels
over a TLS session — and ML-KEM (FIPS 203) is the post-quantum key
exchange that protects those sessions, already the default in
Chrome and across Cloudflare's network. NIST's IR 8547 deprecates
today's quantum-vulnerable public-key algorithms after 2030 and
disallows them after 2035, landing inside the same window in which
stablecoins are projected to reach $2 trillion. For stablecoin
investment and trading in the near future, the transport is where
the quantum risk to real money lives — and it is already closable,
by default. (Scope: ML-KEM secures the transport/key exchange; the
on-chain signatures need ML-DSA/FIPS 204, the next migration.)

## Web UI

`python3 -m museintelligence --serve` starts a stdlib-only UI on
`http://127.0.0.1:8000/` with pages for the dashboard (OODA status),
documents, renderings, provenance, quarantine, the gates runner,
the sentiment-envelope viewer, and the GitHub panel. It works
offline except for model and GitHub calls, which the user triggers
explicitly.

## Open-source model

The app's reasoning engine is an open-source, open-weights model:

- **Default model:** `Qwen/Qwen2.5-7B-Instruct` — instruction-tuned
  7B, Apache License 2.0, ungated on Hugging Face. Model page:
  <https://huggingface.co/Qwen/Qwen2.5-7B-Instruct>
- **Pinning rule:** the model is loaded only at a commit SHA pinned
  in the configuration — never at a floating branch or tag. At build
  time the SHA is resolved and pinned via the TOOL-GH-01 flow
  (`pin_commit_sha` to resolve the ref, `verify_ref` to check it)
  and recorded in the app configuration. The shipped
  `config.example.yaml` holds the placeholder "to be pinned at
  build time"; no SHA is invented here.
- **No downloads:** the app never downloads weights. Loading uses
  `local_files_only=True`, so weights must already be in the local
  Hugging Face cache at the pinned revision. If Transformers is not
  installed, or the weights are not cached, the backend fails
  cleanly with a clear message.
- **The model is a reasoning engine only.** Its outputs are
  GENERATED_ANALYSIS; the underlying claims stay SOURCE_REPORTED
  until a human reviews them.

Copy `config.example.yaml` to `config.yaml` and pin the SHA there
when the app is built.

## Repository layout

```
museintelligence/      the app package (ingest, render, provenance,
                       quarantine, gates, market, github, model,
                       server, __main__)
tools/                 reused tools: github_call.py (TOOL-GH-01) and
                       aequitas_gate_linter.py (18-gate checklist)
templates/             06_market_sentiment_envelope.json (TOOL-MKT-01)
data/                  registry.json, quarantine.json, documents/,
                       envelopes/, renderings/
docs/                  repository MCP maps (SVG), the MCP road map
                       (SVG), the Gemini architecture review, the
                       LangChain Deep Agents proposal, the arXiv
                       papers, the blog scrape, the governance
                       reconciliation and acceptance report
governance/            PC-001 fail-closed amendment and the Policy
                       Conflict Register (PC-001–PC-009)
agents/                the five-agent registry (registry.yaml) and
                       per-agent task contracts (contracts/)
wiki/                  the reading-room index (index.md)
examples/              a valid market-sentiment envelope
tests/                 stdlib unittest suite
.github/workflows/     gates.yml — runs the linter on push/PR
```

## Acceptance

Every change must pass the 18-gate checklist before it leaves
`DRY_RUN` status:

```sh
python3 tools/aequitas_gate_linter.py .
```

Gates D2 (context vs. authorization separation) and E3 (human
sign-off) are MANUAL by design and are confirmed by a human, not
by the scan.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
