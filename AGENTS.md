# AGENTS.md — MuseIntelligence ICD 203 Agent Governance

## 1. Purpose & Authority Boundary
### 1.1 Zero Direct LLM Execution Authority
### 1.2 Advisory-Only Role vs. Deterministic State Transitions
### 1.3 Single Point of Entry (Scoped Strictly to Touchpoints Served)
## 2. Fail-Closed Operating Mandate (PC-001)
### 2.1 Default-Deny Execution Behavior
### 2.2 Exception Handling & Halt Conditions
### 2.3 Escalation Path to Human Adjudicators
## 3. Agent Roster & Scoped Permissions
### 3.1 Retrieval Agent (Hugging Face Open-Source Layer Only)
### 3.2 Graph Verification Agent (Read-Only Cypher / Predicate Audit)
### 3.3 Sentiment & Triage Agent (Strict `SENTIMENT_ONLY` Output Envelope)
### 3.4 Twin Reconciliation Agent (Read/Propose Only — No Write/Notarize)
### 3.5 Publish/Send Staging Agent (AI-Studio-First Enforcement)
## 4. ICD 203 Evidentiary Guardrails for Agents
### 4.1 Embeddings Are Never Evidence
### 4.2 Vector Similarity Is Not Corroboration
### 4.3 Mandatory Separation of Source Fact, Graph Inference, and Sentiment
## 5. Model Integrity & Deployment Modes
### 5.1 Pinned Model SHAs / Cryptographic Hashes (Mandatory Pre-Flight Check)
### 5.2 Air-Gapped Local Inference Profile
### 5.3 Model Drift & Unauthorized Weight Rejection (PC-001 Trigger)
## 6. Human-in-the-Loop (HITL) Gate Protocol
### 6.1 Automated Gate Checks (16 PASS Baseline)
### 6.2 Mandatory Human Review Gates (2 MANUAL Baseline)
### 6.3 AI-Studio-First Review Checkpoint Before Publish or Send

## Exact correction lines (Gemini 4 Neon, AI Studio, Dec 10, 2026)

- **Precedence Order (Non-Invertible):** `Human Policy > AGENTS.md > AEQUITAS > Task Contract > CHAIN.md > Model Preference`.
- **Agent Pipeline (5 Roles):** `ingest` -> `research` -> `graph` -> `gate` -> `render`. No agent may self-approve across role boundaries.
- **Fail-Closed Control (PC-001):** All six triggers operate fail-closed; any missing provenance, unresolved predicate conflict, or policy ambiguity halts execution until human resolution.
- **Gate Accounting:** `16 PASS` (automated) and `2 MANUAL` (human sign-off). Automated pass status never substitutes for the 2 required human gates.
- **Pre-Publish Control:** External publish/send actions require AI-Studio-first review (`JustAskGemini` + `JustAskMuse`) before release.
- **Entry-Point Scope:** This pipeline functions as a single point of entry solely for the touchpoints explicitly configured and served by this repository.
