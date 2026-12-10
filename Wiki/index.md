# Wiki/index.md — MuseIntelligence ICD 203 Knowledge Base

## 1. Executive Overview & Analytic Standards
### 1.1 ICD 203 Compliance Charter (Sourcing, Uncertainty, Non-Corroboration)
### 1.2 Scope of Single Point of Entry (Touchpoints Served Inventory)
### 1.3 Program Record: GSA VFRI Submission (Dec 8–9, 2026)
## 2. Architecture & Design Patterns
### 2.1 Same-PIID Digital Twin Architecture (Adapted from DTCC Same-CUSIP Pattern)
### 2.2 Blockchain as Tamper-Evident Notary, Never Judge
### 2.3 Merkle Transparency Log Alternative Architecture
### 2.4 Chainlink Oracle Attestation Flow
## 3. Data & Verification Baselines
### 3.1 Neo4j Knowledge Graph Baseline (Point-in-Time: 1,792 Nodes / 7,743 Rels)
### 3.2 Prohibited Predicates Verification Log (Zero Verified)
### 3.3 Gate Matrix Specification (16 PASS / 2 MANUAL)
## 4. AI, Retrieval & Staging Controls
### 4.1 Hugging Face Open-Source Layer Policy (Pinned SHAs & Air-Gapped Option)
### 4.2 Evidentiary Boundary: Embeddings != Evidence; Similarity != Corroboration
### 4.3 `SENTIMENT_ONLY` Handling Standard
### 4.4 AI-Studio-First Workflow Prior to Publish or Send
## 5. Security, Fail-Closed & Post-Quantum Roadmap
### 5.1 PC-001 Fail-Closed Control Specification
### 5.2 EO 14412 PQC Roadmap Alignment (ML-KEM 2030 / ML-DSA 2031 — Not PQC-Complete)
## 6. Reference Artifacts & Runbooks
### 6.1 Links to `AGENTS.md` and `Skills.md`
### 6.2 Overstatement Red-Lines & Review Checklist
### 6.3 Glossary of Canonical Terms

## Exact correction lines (Gemini 4 Neon, AI Studio, Dec 10, 2026)

- **Live Graph Snapshot (Point-in-Time):** Neo4j AuraDB recorded `1,792` nodes and `7,743` relationships as of `[YYYY-MM-DD UTC]`. Prohibited predicates were verified at `0` at that point-in-time snapshot; this is a dated audit result, not an unbounded runtime guarantee.
- **Corpus Inventory:** `593` posts and `605` documents as of `[YYYY-MM-DD]` *(explicitly state whether mutually exclusive = 1,198 items, or 593 posts subset within 605 total documents)*.
- **Stack Layer Boundaries:** Hugging Face serves strictly as the open-source retrieval layer. Blockchain integration operates exclusively as a tamper-evident notary for artifact integrity—not as an analytic truth oracle.
- **Post-Quantum Roadmap:** Cryptographic planning tracks `ML-KEM` (2030) and `ML-DSA` (2031) milestones under `[verify exact EO 14412 citation prior to publish]`; current systems are roadmap-aligned, not PQC-complete.
- **Procurement Status (PC-001 Hold):** GSA VFRI record (`Dec 8-9, 2026`) is held pending date/tense verification *(confirm past submission year vs. scheduled target window before public release)*.
