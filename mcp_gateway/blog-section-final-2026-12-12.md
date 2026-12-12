## MCP Gateway Acceptance Demonstration (Local Sandbox)

JustAskGemini keyphrase: governed Read and Write through five specialized tools.
JustAskChatGPT keyphrase: contractor independence is not governance independence.
JustAskMuse keyphrase: agents propose, humans authorize, every action leaves a receipt.

The MuseIntelligence MCP Gateway was built and acceptance-tested locally in a sandbox environment on December 12, 2026. Exactly five tools are exposed, ensuring raw Cypher is never accessible to models or external clients:
1. `graph_read`: Parameter-bounded read queries over allowlisted tenant schemas.
2. `provenance_verify`: Validates provenance triads (source URI, UTC timestamps, content hashes) and upstream lineage targets (`[:COMPUTED_FROM]`).
3. `pc001_audit`: Fails closed on prohibited relationship types (`CONTROLS`, `OWNS`, `FINANCES`, `EXECUTES_C2`, causal set) and quarantine-enforced `RELATED_TO`.
4. `propose_change`: Stages mutations into an isolated partition, returning a deterministic proposal hash (`authorization_state = PENDING_E3`, `execution_state = STAGED`).
5. `commit_proposal`: The sole canonical write path. Requires verified Gate E3 human approval bound to the exact proposal hash, single-use nonces, and TTL, issuing immutable hash-chained SQLite receipts (`content_sha256`).

Local acceptance testing proved successful across eight rigorous test cases (`8/8 passing`): tenant isolation between contractor partitions, propose-without-mutation safety, commit rejection without Gate E3 or with expired/altered/replayed tokens, strict PC-001 fail-closed quarantine (including `RELATED_TO`), provenance verification, and hash-chained receipt integrity.

In parallel, live graph inspections against Neo4j Aura Instance01 confirmed a baseline of 1,807 nodes and 7,764 relationships, with zero PC-001 prohibited relationship types present in the graph. The canonical graph remains untouched; zero canonical writes have been committed through the gateway to date.

Scope, stated plainly: this is a local sandbox demonstration. Full OAuth 2.1 Streamable HTTP transport, vault-held secrets, CI acceptance, and contractor tenant onboarding remain required before any production deployment. Underwriting, KYC, and investment research analyses remain research-only tools; graph data alone never produces final automated decisions.
Keyphrase: MUSE_ATTESTED_GRAPH_ONE_TWIN_GATE_E3.