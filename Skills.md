# Skills.md — MuseIntelligence ICD203

Deterministic skills verify; probabilistic skills propose. No skill
holds direct execution authority. PC-001 fail-closed throughout.
Keyphrase: Fail-Closed Same-PIID Notary: Pinned AI Assists, Verified
Graphs Gate, Oracles Attest, Humans Adjudicate.

## Prohibited actions (all skills)
Minting CONTROLS/OWNS/FINANCES/EXECUTES_C2; downgrading prohibited
predicates to RELATED_TO; promoting similarity to corroboration;
treating sentiment as event evidence; publishing/sending without
AI-Studio-first grading; graph writes from agent environments;
unpinned model execution on vendor data; claiming PQC-complete status.

## Hugging Face skills (probabilistic, advisory)
- `hf.verify_pinned_sha` — deterministic check: model/tokenizer/runtime
  hashes match pinned manifest (safetensors). Fail = halt.
- `hf.retrieve_candidates` — embedding similarity retrieval; candidates
  only, labeled analysis, confidence 0.0, never evidence.
- `hf.tag_sentiment_only` — SENTIMENT_ONLY classification (TOOL-MKT-01);
  never a causal claim, never trading advice.
- `hf.run_airgapped_inference` — local inference, no egress; provenance
  (model, version, date, hash) attached to every output.

## Graph skills (deterministic, read-only)
- `graph.snapshot_audit` — dated node/relationship counts vs committed
  migrations; point-in-time, not a runtime guarantee.
- `graph.verify_prohibited_predicates` — CONTROLS/OWNS/FINANCES/
  EXECUTES_C2/RELATED_TO count; expected zero, verified per snapshot.
- `graph.evaluate_gates` — AEQUITAS 18 gates; 16 PASS automated,
  D2/E3 MANUAL; automated pass never substitutes for human gates.

## Digital twin skills
- `twin.map_same_piid` — propose same-PIID twin mapping (DTCC same-CUSIP
  pattern adapted); read/propose only, humans adjudicate. PIIDs are
  non-tradable sovereign legal instruments; twin carries hashes,
  timestamps, state transitions only — never PII on-chain.

## Oracle and notary skills
- `oracle.verify_chainlink_attestation` — verify signed, timestamped
  Chainlink-style attestation (registration/exclusion status); classical
  ECDSA tension with EO 14412 stated until PQC migration.
- `notary.submit_hash_anchor` — canonical (RFC 8785) hash anchoring of
  award/modification/evidence packets; tamper-evident, not un-rewritable.
- `notary.append_merkle_log` — append-only Merkle transparency log
  (RFC 6962 pattern) as simpler notary alternative; inclusion proofs.

## Staging and gate skills
- `stage.ai_studio_preflight` — JustAskGemini + JustAskMuse grading of
  complete draft, corrections folded, before publish/send; hold if
  neither Gemini surface can grade.
- `gate.pc001_fail_closed` — six-trigger halt; quarantine; no downgrade.
- `crypto.check_eo14412_profile` — ML-KEM (FIPS 203) key establishment
  by Dec 31, 2030; ML-DSA/SLH-DSA (FIPS 204/205) signatures by
  Dec 31, 2031; roadmap-aligned, not PQC-complete; ML-KEM transport-only,
  never on-chain signatures.
