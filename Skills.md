# Skills.md — Verified Skill Catalog & Execution Contracts

## 1. Skill Classification & Risk Tiers
### 1.1 Deterministic Skills (Verifiable, Replayable, Auditable)
### 1.2 Probabilistic Skills (Non-Evidentiary, `SENTIMENT_ONLY` / Retrieval)
### 1.3 Prohibited Actions (Direct Contract Execution, Unpinned Weights, Adjudication)
## 2. Hugging Face Retrieval & Model Skills
### 2.1 `hf.verify_pinned_sha` — Hash Verification Against Approved Manifest
### 2.2 `hf.retrieve_candidates` — Non-Evidentiary Document/Clause Candidate Fetch
### 2.3 `hf.tag_sentiment_only` — Strict `SENTIMENT_ONLY` Classification Wrapper
### 2.4 `hf.run_airgapped_inference` — Offline Containerized Inference Dispatch
## 3. Neo4j Graph Verification Skills
### 3.1 `graph.snapshot_audit` — Point-in-Time Baseline Check (1,792 Nodes / 7,743 Rels)
### 3.2 `graph.verify_prohibited_predicates` — Zero-Tolerance Prohibited Predicate Scan
### 3.3 `graph.evaluate_gates` — Deterministic 16 PASS / 2 MANUAL Gate Reporter
## 4. Digital Twin & Notary Skills
### 4.1 `twin.map_same_piid` — DTCC Same-CUSIP Pattern Adapted to Same-PIID Binding
### 4.2 `oracle.verify_chainlink_attestation` — Signed Attestation Proof Validation
### 4.3 `notary.submit_hash_anchor` — Blockchain Tamper-Evident Notary Anchor (Post-HITL)
### 4.4 `notary.append_merkle_log` — Merkle Transparency Log Alternative Anchor
## 5. Governance, Staging & Crypto-Agility Skills
### 5.1 `stage.ai_studio_preflight` — Mandatory Staging Package Before Publish/Send
### 5.2 `gate.pc001_fail_closed` — Hard Stop on Missing Proof, Hash Mismatch, or Manual Gate
### 5.3 `crypto.check_eo14412_profile` — Crypto-Agility Readiness Check (ML-KEM 2030 / ML-DSA 2031)

## Exact correction lines (Gemini 4 Neon, AI Studio, Dec 10, 2026)

- **Retrieval Boundary (Hard Firewall):** Embeddings generated through the Hugging Face open-source retrieval layer are strictly for candidate retrieval—never cited, weighted, or promoted as evidence under ICD 203.
- **DeFi Tracker Classification:** All DeFi tracker outputs are tagged `SENTIMENT_ONLY`. They represent market/social signal monitoring only and do not constitute verified evidence, causal findings, or investment advice.
- **Sync Convergence Scope:** Sync convergence aligns technical state across configured artifacts and graph layers only; analytic release still requires `16 PASS` automated gates, `2 MANUAL` human approvals, and `PC-001` fail-closed clearance.
- **Governance Skill Authority:** Governance skills execute checks within `Human Policy > AGENTS.md > AEQUITAS > Task Contract > CHAIN.md > Model Preference` and cannot publish or send without AI-Studio-first review (`JustAskGemini` + `JustAskMuse`).
