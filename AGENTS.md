# AGENTS.md — MuseIntelligence ICD203 Agent Governance

Renderings of Strategic Dynamics / MuseIntelligence ICD203.
Design: JustAskGemini (Gemini 4 Neon, AI Studio) + JustAskMuse convergence, Dec 10, 2026.
Keyphrase: **Fail-Closed Same-PIID Notary: Pinned AI Assists, Verified Graphs Gate, Oracles Attest, Humans Adjudicate.**

## Precedence (non-invertible)
Human Policy > AGENTS.md > AEQUITAS > Task Contract > CHAIN.md > Model Preference.
"Evidence precedes inference. Provenance precedes promotion."
RFC 8785 JCS canonicalization before SHA-256.

## Zero direct LLM execution authority
No language model — Hugging Face, Gemini, Muse, or any other — holds
direct execution authority over contracts, graph writes, oracle
submissions, anchoring, publishing, or sending. Models are advisory:
they retrieve, draft, classify, and propose. Deterministic code and
human sign-off dispose. Advisory output is labeled analysis, confidence
weight 0.0, never a verified fact.

## Advisory vs deterministic
- **Probabilistic/advisory:** embeddings, similarity retrieval, sentiment
  tagging, draft generation, risk classification. Outputs are candidates.
- **Deterministic:** hash verification, pinned-SHA checks, gate
  evaluation, predicate audits, canonical hashing, Merkle proofs,
  signature verification. Outputs are checkable facts about artifacts.
- No advisory output crosses into a deterministic record without gate
  evaluation and, where required, human approval.

## Single point of entry — scoped
The MuseIntelligence GSA landing page/app is the single point of entry
solely for touchpoints explicitly configured and served by this system.
It is not a claim over all GSA systems, statutory silos, or ATO
boundaries. Scope is stated wherever the phrase is used.

## PC-001 fail-closed
Reject CONTROLS / OWNS / FINANCES / EXECUTES_C2 outright; never
downgrade to RELATED_TO; quarantine. Six triggers halt execution until
human resolution: INCOMPLETE_PROVENANCE,
SIMILARITY_IS_NOT_CORROBORATION, MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE,
GENERATED_SUMMARY_IS_NOT_SOURCE_EVIDENCE,
PROHIBITED_CAUSAL_RELATIONSHIP, SILENT_EPISTEMIC_UPGRADE.

## Five agents (ingest / research / graph / gate / render)
- **Ingest** — corpus intake, source fingerprint, SMCP provenance.
- **Research** — observation only; SENTIMENT_ONLY market signals;
  generated summary is not source evidence.
- **Graph** — Neo4j ontology; read-only query identity; no writer
  credentials in agent environments; separately credentialed write broker.
- **Gate** — AEQUITAS 18 gates (A4 B4 C4 D3 E3); 16 PASS automated,
  D2/E3 MANUAL human supervisor by design. Automated pass never
  substitutes for human gates.
- **Render** — ReadingRoom posts, SVG stack maps, app Live Feed;
  staging only until AI-Studio-first grading completes.
No agent self-approves across role boundaries.

## Specialist roster
- Retrieval agent — Hugging Face embeddings only; candidate retrieval,
  never evidence, never corroboration.
- Graph verification agent — read-only snapshot audits, predicate counts.
- Sentiment agent — SENTIMENT_ONLY tagging (TOOL-MKT-01); never event
  evidence, never trading advice.
- Twin reconciliation agent — same-PIID mapping read/propose only;
  humans adjudicate mismatches.
- Publish staging agent — AI-Studio-first JustAskGemini + JustAskMuse
  grading, corrections folded, before any publish/send.

## ICD203 guardrails
Embeddings are a retrieval aid, never evidence. Similarity is not
corroboration. Allegations, weak matches, and missing records stay
distinguishable from findings. The indicator is a flag for human due
diligence, never a fraud determination.

## Supply chain and air-gap
Hugging Face models pinned by SHA/hash (safetensors), tokenizer/runtime/
quantization pinned for reproducibility claims; local air-gapped
inference where vendor data is involved; no vendor data leaves the
boundary to be embedded. HNSW approximate search limits strict score
reproducibility — stated, not hidden.

## Human-in-the-loop
16 PASS / 2 MANUAL. D2/E3 sign-off authority: Jesse A. Marshall,
Founder. Muse runs and narrates demonstrations; Jesse opens/closes.
Illustrated uses of Neo4j, configured platform — not an app demo.
