# Runtime correction candidate — AEQ-RUNTIME-PUSH-20261221-001

Draft review only. Functional acceptance HOLD; PC-001 fail-closed policy; Gate E3 retired, not active. Pinned base 40bce0f44eb66fb530ed0c647b024656164d589e.

The 001/002 baseline reproduced four failures. Candidate 003/004 passed 13/13 in Aequitas and Gemini Hydrogen; the additional local MCP scenario passed 11/11, but Gemini lacked the MCP SDK. These were isolated tests, not live application proof.

This branch refines the hypothetical candidate: retain missing-provenance claims in a strictly quarantine-only record without inventing a source ID or retrieval timestamp; reject prohibited relations and invalid state on add, incomplete route and reload. Noncausal relations already allowed on fully attributed records are not a downgrade path. Strict JSON intake rejects duplicate names and nonfinite constants. The serializer delegates number and string encoding to Node ECMAScript and recursively sorts keys; Node 24 is explicit in CI. This is a candidate, not comprehensive RFC 8785 conformance; legacy receipt hashes must not be silently recomputed. Runtime installations need an approved Node dependency or a reviewed alternative. Missing Node fails execution, not success.

Actual pre-push local verification: unchanged 13-test sandbox harness passed; 18 original relevant repository tests and six added regression tests passed (24/24). Full repository suite and acceptance gates not locally run; draft CI must evaluate them. The push candidate differs from 003/004 in preserving incomplete quarantine payloads and existing noncausal compatibility; new candidate tested locally only. No independently reviewed or deployed runtime claimed.

Next: test real authenticated READ and staged-WRITE against existing Prompt Window, persistent receipt and actual app-generated customer bundle; do not copy the synthetic MCP service into production. Full JCS vectors, explicit raw blocked evidence retention, verified PDF extraction, deployment, live tool discovery and customer ChatGPT interoperability remain unverified. No merge or canonical graph write authorized by this document.

## Customer Neo4j provision — Jesse clarification

The actual application graph MCP tool service must address an authorized customer-provisioned Neo4j server/subscription (customer retains deployment choice, credentials, tenancy and permissions). SQLite in the hypothetical test was local staging/receipt storage, not a substitute for the Neo4j graph backend. Do not require or acquire a subscription automatically. If the authorized Neo4j endpoint and credentials are absent or discovery fails, report graph tools NOT LIVE; no fallback synthetic graph facts. Verify authenticated tenant-bound READ, scoped staged proposal, PC-001 and denial of canonical commit before connection acceptance. No Neo4j server was contacted or credentials changed in this candidate.
