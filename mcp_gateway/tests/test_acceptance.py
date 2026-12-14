import sys, tempfile, time, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent.parent))
from gateway import Gateway, GateError, PC001

def node(nid="t1"):
    return {"label":"SyntheticTest","node_id":nid,"props":{"evidence_class":"ATTESTED_STATE",
      "provenance":{"source_id":"synthetic","source_locator":"test","retrieved_at":"2026-12-12","content_sha256":"abc"}}}

class Acceptance(unittest.TestCase):
    def setUp(self):
        self.g=Gateway(tempfile.mktemp(suffix=".db"), secret="test-secret")
    def stage(self, tenant="contractor-a", rel="MENTIONS"):
        return self.g.propose_change(tenant,[node()],[ {"src":"t1","dst":"t1","rel":rel}])
    def test_tenant_isolation(self):
        p=self.stage(); e=self.g.issue_e3("Jesse",p["proposal_hash"])
        self.g.commit_proposal("contractor-a",p["proposal_hash"],e)
        self.assertEqual(len(self.g.graph_read("contractor-a","SyntheticTest")["nodes"]),1)
        self.assertEqual(len(self.g.graph_read("contractor-b","SyntheticTest")["nodes"]),0)
        with self.assertRaises(GateError): self.g.graph_read("contractor-b","Post")
    def test_read_only_first_three(self):
        before=self.g.db.execute("SELECT count(*) FROM nodes").fetchone()[0]
        self.g.graph_read("gsa","Post"); self.g.provenance_verify("gsa","x"); self.g.pc001_audit("gsa",[])
        self.assertEqual(before,self.g.db.execute("SELECT count(*) FROM nodes").fetchone()[0])
    def test_propose_no_mutation(self):
        self.stage()
        self.assertEqual(self.g.db.execute("SELECT count(*) FROM nodes").fetchone()[0],0)
    def test_commit_no_e3(self):
        p=self.stage()
        with self.assertRaises(GateError): self.g.commit_proposal("contractor-a",p["proposal_hash"],None)
    def test_commit_expired_replay_altered(self):
        p=self.stage(); e=self.g.issue_e3("Jesse",p["proposal_hash"],ttl=-1)
        with self.assertRaises(GateError): self.g.commit_proposal("contractor-a",p["proposal_hash"],e)
        e=self.g.issue_e3("Jesse",p["proposal_hash"]); bad=dict(e); bad["principal"]="Mallory"
        with self.assertRaises(GateError): self.g.commit_proposal("contractor-a",p["proposal_hash"],bad)
        self.g.commit_proposal("contractor-a",p["proposal_hash"],e)
        p2=self.g.propose_change("contractor-a",[node("t2")],[])
        with self.assertRaises(GateError): self.g.commit_proposal("contractor-a",p2["proposal_hash"],e)  # replay/hash
    def test_pc001_four_and_related(self):
        for rel in ["CONTROLS","OWNS","FINANCES","EXECUTES_C2","RELATED_TO"]:
            with self.assertRaises(GateError): self.stage(rel=rel)
            self.assertEqual(self.g.pc001_audit("contractor-a",[{"src":"a","dst":"b","rel":rel}])["status"],"FAIL_CLOSED")
    def test_provenance_and_receipt_chain(self):
        p=self.stage(); e=self.g.issue_e3("Jesse",p["proposal_hash"])
        r=self.g.commit_proposal("contractor-a",p["proposal_hash"],e)
        self.assertEqual(self.g.provenance_verify("contractor-a","t1")["provenance_status"],"VERIFIED")
        self.assertTrue(self.g.verify_receipt_chain())
        self.assertIn("receipt_hash",r["receipt"])
    def test_no_raw_cypher(self):
        with self.assertRaises(GateError):
            self.g.propose_change("contractor-a",[{"label":"SyntheticTest","node_id":"x","props":{"cypher":"DELETE"}}],[])

class NegativeGates(unittest.TestCase):
    def setUp(self):
        self.path=tempfile.mktemp(suffix=".db")
        self.g=Gateway(self.path, secret="test-secret")
    def test_crowd_sentiment_sole_justification_rejected(self):
        with self.assertRaises(GateError):
            self.g.propose_change("contractor-a",[node("cs1")],[],evidence_class="CROWD_SENTIMENT",action="trade",justification_evidence=["CROWD_SENTIMENT"])
        # corroborated justification is not sole -> stages
        p=self.g.propose_change("contractor-a",[node("cs2")],[],evidence_class="CROWD_SENTIMENT",action="trade",justification_evidence=["CROWD_SENTIMENT","ATTESTED_STATE"])
        self.assertEqual(p["execution_state"],"STAGED")
    def test_contractor_collateral_gate_rejected(self):
        with self.assertRaises(GateError):
            self.g.propose_change("contractor-a",[{"label":"SyntheticTest","node_id":"col1","props":{"collateral":"tokenized_asset"}}],[],action="collateral_pledge")
    def test_gsa_write_no_e3_rejected(self):
        p=self.g.propose_change("gsa",[node("gsa1")],[])
        with self.assertRaises(GateError): self.g.commit_proposal("gsa",p["proposal_hash"],None)
        self.assertEqual(len(self.g.graph_read("gsa","SyntheticTest")["nodes"]),0)
    def test_persistence_proposal_and_nonce_ledger_across_reopen(self):
        p=self.g.propose_change("contractor-a",[node("persist1")],[])
        e=self.g.issue_e3("Jesse",p["proposal_hash"])
        self.g.close()
        g2=Gateway(self.path, secret="test-secret")
        r=g2.commit_proposal("contractor-a",p["proposal_hash"],e)
        self.assertEqual(r["execution_state"],"COMMITTED")
        self.assertTrue(g2.verify_receipt_chain())
        p2=g2.propose_change("contractor-a",[node("persist2")],[])
        with self.assertRaises(GateError): g2.commit_proposal("contractor-a",p2["proposal_hash"],e)
        g2.close()

if __name__=="__main__": unittest.main(verbosity=2)
