# MuseIntelligence MCP Gateway (local demonstration, 2026-12-12)

Five tools: `graph_read`, `provenance_verify`, `pc001_audit` (read-only),
`propose_change` (stages only), `commit_proposal` (Gate E3 write).
Tenant isolation, firm rule pack (per-tenant label allowlist + policy version),
PC-001 fail-closed (CONTROLS/OWNS/FINANCES/EXECUTES_C2 + causal set,
RELATED_TO quarantined, never downgrade), Gate E3 HMAC token bound to
proposal hash with single-use nonce + expiry, SQLite WAL hash-chained receipts.
No raw Cypher exposed; Neo4j live access is fixed-template read-only counts/schema
via Query API. Canonical Neo4j graph was NOT mutated in demonstration;
synthetic test node lived in local tenant partition and was cleaned up with receipt.

Run: `python3 -m unittest discover -s tests -v` — 8/8 pass 2026-12-12.
Live read 2026-12-12: 1,807 nodes / 7,764 relationships, PC-001 types absent.
Not production-ready: no OAuth server, no Streamable HTTP transport yet,
gateway secret must move to vault/KMS, acceptance in CI + tenant onboarding pending.

## Gemini corrections applied 2026-12-12 (gateway A- 92, tests A 93, blog B+ 88)
- HIGH persistence fixed: SQLite WAL + synchronous=FULL + busy_timeout; proposals committed (BEGIN IMMEDIATE) before return; durable issued-nonce ledger (`issued_nonces`) verified at commit; nonce consumption + apply + proposal state + receipt in one atomic transaction; reopen persistence tested.
- Negative tests added: CROWD_SENTIMENT sole trade justification rejected (corroborated stages), contractor collateral gate rejected (collateral_accepted=False all tenants), GSA write without E3 rejected. Total 12/12.
- Blog final verbatim: blog-section-final-2026-12-12.md (not published).
