#!/usr/bin/env python3
"""MuseIntelligence MCP Gateway — five governed tools, no raw Cypher exposed.

Tools: graph_read, provenance_verify, pc001_audit (read-only),
propose_change (stages only, no canonical mutation),
commit_proposal (write, Gate E3 single-use nonce/expiry/hash required).
Tenant isolation + firm rule pack enforced server-side. Receipts in
SQLite WAL, hash-chained. Neo4j access (optional) via fixed read templates
through Query API; credentials never printed.
"""
import hashlib, hmac, json, math, os, secrets, sqlite3, time
from pathlib import Path

PC001 = {"CONTROLS","OWNS","FINANCES","EXECUTES_C2",
 "CAUSES","DRIVES","TRIGGERS","LEADS_TO","IMPACTS","FORCES","PROVES",
 "INDUCES","BECAUSE_OF","PREDICTS_CAUSALLY","MOVES","GUARANTEES","WINS","DISQUALIFIES"}
ALLOWED_RELS = {"MENTIONS","CITES","COMPUTED_FROM","HAS_KEYWORD","IN_LIBRARY",
 "STAGED_FOR","REVIEWED_BY","ATTESTED_BY","PLEDGED_TO_SYNTHETIC"}
EVIDENCE = {"TRADED_FACT","ATTESTED_STATE","ISSUER_REPORTED","DERIVED","CROWD_SENTIMENT"}

def canon(obj): return json.dumps(obj, sort_keys=True, separators=(",",":"), ensure_ascii=False)
def sha(obj): return hashlib.sha256(canon(obj).encode()).hexdigest()

class GateError(Exception): pass

class Gateway:
    def __init__(self, db_path, secret=None, tenants=None):
        self.db_path = str(db_path)
        self.secret = secret or os.environ.get("MCP_GATEWAY_SECRET") or secrets.token_hex(32)
        # tenants: {tenant_id: {"labels":[...], "policy_version":str}}
        self.tenants = tenants or {
            "gsa": {"labels":["Post","Keyword","Gate","SyntheticTest"], "policy_version":"gsa-1.0", "collateral_accepted":False},
            "contractor-a": {"labels":["SyntheticTest","Post"], "policy_version":"firm-a-1.0", "collateral_accepted":False},
            "contractor-b": {"labels":["SyntheticTest"], "policy_version":"firm-b-1.0", "collateral_accepted":False},
            "synthetic-test": {"labels":["SyntheticTest"], "policy_version":"synthetic-1.0", "collateral_accepted":False},
        }
        self.kill_switch = False
        self.db = sqlite3.connect(self.db_path, timeout=30, isolation_level=None)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("PRAGMA busy_timeout=30000")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS nodes(tenant TEXT,label TEXT,node_id TEXT,props TEXT,PRIMARY KEY(tenant,node_id));
        CREATE TABLE IF NOT EXISTS rels(tenant TEXT,src TEXT,dst TEXT,rel TEXT);
        CREATE TABLE IF NOT EXISTS proposals(hash TEXT PRIMARY KEY,tenant TEXT,payload TEXT,state TEXT,created REAL);
        CREATE TABLE IF NOT EXISTS nonces(nonce TEXT PRIMARY KEY,used REAL);
        CREATE TABLE IF NOT EXISTS issued_nonces(nonce TEXT PRIMARY KEY,principal TEXT,proposal_hash TEXT,expiry REAL,issued_at REAL,used_at REAL);
        CREATE TABLE IF NOT EXISTS receipts(id INTEGER PRIMARY KEY AUTOINCREMENT,tenant TEXT,tool TEXT,proposal_hash TEXT,outcome TEXT,prev_hash TEXT,receipt_hash TEXT,ts REAL,detail TEXT);
        """)
        self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")

    def close(self):
        try: self.db.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        finally: self.db.close()
    # --- internal ---
    def _tenant(self, tenant):
        if tenant not in self.tenants: raise GateError(f"unknown tenant {tenant}")
        return self.tenants[tenant]
    def _no_cypher(self, obj):
        s = canon(obj).lower()
        if "cypher" in s or "write-cypher" in s: raise GateError("raw Cypher not exposed")
    def _receipt(self, tenant, tool, phash, outcome, detail=""):
        prev = self.db.execute("SELECT receipt_hash FROM receipts ORDER BY id DESC LIMIT 1").fetchone()
        prev = prev[0] if prev else "GENESIS"
        ts = time.time()
        body = {"tenant":tenant,"tool":tool,"proposal_hash":phash,"outcome":outcome,"prev_hash":prev,"ts":ts,"detail":detail}
        rh = sha(body)
        self.db.execute("INSERT INTO receipts(tenant,tool,proposal_hash,outcome,prev_hash,receipt_hash,ts,detail) VALUES(?,?,?,?,?,?,?,?)",
                        (tenant,tool,phash,outcome,prev,rh,ts,detail))
        return {"receipt_hash":rh,"prev_hash":prev,"ts":ts,"outcome":outcome}
    def verify_receipt_chain(self):
        prev="GENESIS"
        for row in self.db.execute("SELECT tenant,tool,proposal_hash,outcome,prev_hash,receipt_hash,ts,detail FROM receipts ORDER BY id"):
            body={"tenant":row[0],"tool":row[1],"proposal_hash":row[2],"outcome":row[3],"prev_hash":row[4],"ts":row[6],"detail":row[7]}
            if row[4]!=prev or sha(body)!=row[5]: return False
            prev=row[5]
        return True

    # --- five tools ---
    def graph_read(self, tenant, label, limit=100):
        cfg=self._tenant(tenant)
        if label not in cfg["labels"]: raise GateError("label not allowlisted for tenant")
        limit=max(1,min(int(limit),100))
        rows=self.db.execute("SELECT node_id,props FROM nodes WHERE tenant=? AND label=? LIMIT ?",(tenant,label,limit)).fetchall()
        return {"tenant":tenant,"label":label,"nodes":[{"node_id":r[0],"props":json.loads(r[1])} for r in rows],
                "evidence_class":"ATTESTED_STATE","provenance_status":"SYNTHETIC",
                "authorization_state":"READ_ONLY","execution_state":"NOT_EXECUTED"}

    def provenance_verify(self, tenant, node_id):
        self._tenant(tenant)
        row=self.db.execute("SELECT props FROM nodes WHERE tenant=? AND node_id=?",(tenant,node_id)).fetchone()
        if not row: return {"node_id":node_id,"provenance_status":"UNVERIFIED","detail":"NOT STATED"}
        p=json.loads(row[0]); prov=p.get("provenance",{})
        ok=all(prov.get(k) for k in ("source_id","source_locator","retrieved_at","content_sha256"))
        return {"node_id":node_id,"provenance_status":"VERIFIED" if ok else "UNVERIFIED",
                "evidence_class":p.get("evidence_class","UNVERIFIED")}

    def pc001_audit(self, tenant, relationships=None):
        self._tenant(tenant); violations=[]
        rels=relationships if relationships is not None else \
            [{"src":r[0],"dst":r[1],"rel":r[2]} for r in self.db.execute("SELECT src,dst,rel FROM rels WHERE tenant=?",(tenant,))]
        for r in rels:
            t=str(r.get("rel","")).strip().upper()
            if t in PC001 or t not in ALLOWED_RELS:
                violations.append({"rel":t,"src":r.get("src"),"dst":r.get("dst"),"action":"QUARANTINE"})
            if t=="RELATED_TO": violations.append({"rel":t,"action":"QUARANTINE_NO_DOWNGRADE"})
        return {"tenant":tenant,"status":"PASS" if not violations else "FAIL_CLOSED","violations":violations}

    def propose_change(self, tenant, nodes, relationships, evidence_class="ATTESTED_STATE", action="graph_write", justification_evidence=None):
        cfg=self._tenant(tenant); self._no_cypher({"n":nodes,"r":relationships})
        if evidence_class not in EVIDENCE: raise GateError("bad evidence_class")
        just=list(justification_evidence) if justification_evidence is not None else [evidence_class]
        if any(j not in EVIDENCE for j in just): raise GateError("bad justification_evidence")
        if action in {"trade","buy","sell","execute_trade","non_polymarket_trade"} and set(just)=={"CROWD_SENTIMENT"}:
            raise GateError("CROWD_SENTIMENT sole justification rejected: quarantined Tier 5, never sole non-Polymarket trade justification")
        blob=canon({"n":nodes,"r":relationships,"action":action}).lower()
        collateral_intent = action in {"collateral_pledge","pledge_collateral","tokenized_collateral"} or "collateral" in blob or "pledged_to" in blob
        if collateral_intent and not cfg.get("collateral_accepted", False):
            raise GateError("contractor collateral gate: tokenized assets not accepted as collateral for this tenant; app utility blocked until acceptance")
        for n in nodes:
            for v in n.get("props",{}).values():
                if isinstance(v,float) and not math.isfinite(v): raise GateError("non-finite numeric")
        audit=self.pc001_audit(tenant, relationships)
        if audit["status"]!="PASS": raise GateError(f"PC-001 FAIL_CLOSED {audit['violations']}")
        payload={"tenant":tenant,"nodes":nodes,"relationships":relationships,"evidence_class":evidence_class,
                 "action":action,"justification_evidence":just,
                 "policy_version":self.tenants[tenant]["policy_version"]}
        ph=sha(payload)
        # Durable proposal: SQLite WAL + synchronous=FULL, committed before return.
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("INSERT OR IGNORE INTO proposals VALUES(?,?,?,?,?)",(ph,tenant,canon(payload),"STAGED",time.time()))
            self.db.execute("COMMIT")
        except Exception:
            self.db.execute("ROLLBACK"); raise
        return {"proposal_hash":ph,"authorization_state":"PENDING_E3","execution_state":"STAGED",
                "provenance_status":"SYNTHETIC","evidence_class":evidence_class}

    def issue_e3(self, principal, proposal_hash, ttl=300):
        """Human Supervisor approval artifact (called by approval surface, not model)."""
        nonce=secrets.token_hex(16); expiry=time.time()+ttl
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("INSERT INTO issued_nonces VALUES(?,?,?,?,?,NULL)",(nonce,principal,proposal_hash,expiry,time.time()))
            self.db.execute("COMMIT")
        except Exception:
            self.db.execute("ROLLBACK"); raise
        body={"principal":principal,"proposal_hash":proposal_hash,"nonce":nonce,"expiry":expiry}
        sig=hmac.new(self.secret.encode(),canon(body).encode(),hashlib.sha256).hexdigest()
        return {**body,"signature":sig}

    def commit_proposal(self, tenant, proposal_hash, e3):
        self._tenant(tenant)
        if self.kill_switch: raise GateError("kill switch tripped")
        if not e3: raise GateError("Gate E3 approval required")
        body={k:e3.get(k) for k in ("principal","proposal_hash","nonce","expiry")}
        sig=hmac.new(self.secret.encode(),canon(body).encode(),hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, e3.get("signature","")): raise GateError("E3 signature invalid / altered")
        if body["proposal_hash"]!=proposal_hash: raise GateError("E3 hash mismatch")
        if time.time()>body["expiry"]: raise GateError("E3 expired")
        issued=self.db.execute("SELECT principal,proposal_hash,expiry,used_at FROM issued_nonces WHERE nonce=?",(body["nonce"],)).fetchone()
        if not issued: raise GateError("E3 nonce not in durable issued ledger")
        if issued[0]!=body["principal"] or issued[1]!=body["proposal_hash"] or issued[2]!=body["expiry"]:
            raise GateError("E3 nonce ledger mismatch / altered")
        if issued[3] is not None or self.db.execute("SELECT 1 FROM nonces WHERE nonce=?",(body["nonce"],)).fetchone():
            raise GateError("E3 nonce replay")
        row=self.db.execute("SELECT payload,state FROM proposals WHERE hash=? AND tenant=?",(proposal_hash,tenant)).fetchone()
        if not row: raise GateError("proposal not found for tenant (isolation)")
        if row[1]=="COMMITTED": raise GateError("already committed")
        payload=json.loads(row[0])
        if self.pc001_audit(tenant,payload["relationships"])["status"]!="PASS": raise GateError("PC-001 FAIL_CLOSED")
        # Re-check domain gates at commit (defense in depth)
        if payload.get("action") in {"trade","buy","sell","execute_trade","non_polymarket_trade"} and set(payload.get("justification_evidence",[]))=={"CROWD_SENTIMENT"}:
            raise GateError("CROWD_SENTIMENT sole justification rejected at commit")
        if ("collateral" in canon(payload).lower() or payload.get("action") in {"collateral_pledge","pledge_collateral","tokenized_collateral"}) and not self.tenants[tenant].get("collateral_accepted",False):
            # allow only if proposal itself was not collateral intent at propose time is impossible; fail closed
            if payload.get("action") in {"collateral_pledge","pledge_collateral","tokenized_collateral"}:
                raise GateError("contractor collateral gate at commit")
        # Atomic: nonce consumption + apply + proposal state + receipt, one txn.
        self.db.execute("BEGIN IMMEDIATE")
        try:
            cur=self.db.execute("UPDATE issued_nonces SET used_at=? WHERE nonce=? AND used_at IS NULL",(time.time(),body["nonce"]))
            if cur.rowcount!=1: raise GateError("E3 nonce replay")
            self.db.execute("INSERT INTO nonces VALUES(?,?)",(body["nonce"],time.time()))
            for n in payload["nodes"]:
                self.db.execute("INSERT OR REPLACE INTO nodes VALUES(?,?,?,?)",
                    (tenant,n["label"],n["node_id"],canon(n.get("props",{}))))
            for r in payload["relationships"]:
                self.db.execute("INSERT INTO rels VALUES(?,?,?,?)",(tenant,r["src"],r["dst"],r["rel"].upper()))
            self.db.execute("UPDATE proposals SET state='COMMITTED' WHERE hash=?",(proposal_hash,))
            receipt=self._receipt(tenant,"commit_proposal",proposal_hash,"COMMITTED",f"principal={body['principal']}")
            self.db.execute("COMMIT")
        except Exception:
            self.db.execute("ROLLBACK"); raise
        return {"proposal_hash":proposal_hash,"authorization_state":"APPROVED_E3",
                "execution_state":"COMMITTED","receipt":receipt}

    def cleanup_synthetic(self, tenant, node_id, e3):
        """Remove synthetic test node; itself a gated write with receipt."""
        # reuse E3 verification via a delete proposal
        p=self.propose_change(tenant,[],[],"ATTESTED_STATE")
        # verify token binds to delete proposal hash
        result=self.commit_proposal(tenant,p["proposal_hash"],e3)
        self.db.execute("BEGIN IMMEDIATE")
        try:
            self.db.execute("DELETE FROM nodes WHERE tenant=? AND node_id=?",(tenant,node_id))
            self.db.execute("DELETE FROM rels WHERE tenant=? AND (src=? OR dst=?)",(tenant,node_id,node_id))
            self.db.execute("COMMIT")
        except Exception:
            self.db.execute("ROLLBACK"); raise
        receipt=self._receipt(tenant,"cleanup_synthetic",p["proposal_hash"],"CLEANED",node_id)
        return {"cleaned":node_id,"receipt":receipt}

# --- Neo4j live read-only (fixed templates, no caller Cypher) ---
def neo4j_live_counts(cred_path="/home/hatch/workspace/neo4j-aura/.credentials.txt"):
    import requests
    from requests.auth import HTTPBasicAuth
    cred={}
    for line in open(cred_path):
        if "=" in line and not line.strip().startswith("#"):
            k,v=line.strip().split("=",1); cred[k.strip()]=v.strip()
    host=cred["NEO4J_URI"].split("://",1)[1]; db=cred.get("NEO4J_DATABASE","neo4j")
    url=f"https://{host}/db/{db}/query/v2"; auth=HTTPBasicAuth(cred["NEO4J_USERNAME"],cred["NEO4J_PASSWORD"])
    out={}
    for name,stmt in [("nodes","MATCH (n) RETURN count(n) AS c"),
                      ("relationships","MATCH ()-[r]->() RETURN count(r) AS c"),
                      ("labels","CALL db.labels() YIELD label RETURN collect(label) AS c"),
                      ("rel_types","CALL db.relationshipTypes() YIELD relationshipType RETURN collect(relationshipType) AS c")]:
        r=requests.post(url,json={"statement":stmt},auth=auth,timeout=60)  # aequitas: allow-network
        r.raise_for_status(); out[name]=r.json()["data"]["values"][0][0]
    out["pc001_present"]=[t for t in out["rel_types"] if t in PC001]
    return out

TOOLS=["graph_read","provenance_verify","pc001_audit","propose_change","commit_proposal"]
if __name__=="__main__":
    print(json.dumps({"tools":TOOLS,"raw_cypher_exposed":False}))
