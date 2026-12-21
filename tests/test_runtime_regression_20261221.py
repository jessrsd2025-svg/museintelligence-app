"""Regression cases reproduced in AEQ-SANDBOX-20261221-001/002."""
import json
import tempfile
import unittest
from pathlib import Path
from museintelligence.provenance import canonical_json, canonical_sha256, IncompleteProvenanceError, SourceRegistry
from museintelligence.quarantine import QuarantineStore, QuarantinedClaim
from museintelligence.ingest import ingest_file

class RuntimeRegressions(unittest.TestCase):
    def claim(self, **overrides):
        a=dict(claim_id="test",text="synthetic",source_id="src",source_locator="fixture://test",retrieval_timestamp="2026-12-21T00:00:00Z",reason="synthetic test")
        a.update(overrides); return QuarantinedClaim(**a)
    def test_alternate_route_denies_predicates(self):
        for relation in ("CONTROLS","OWNS","FINANCES","EXECUTES_C2","RELATED_TO"):
            q=QuarantineStore()
            with self.assertRaises(IncompleteProvenanceError):
                q.route_incomplete(claim_id="x",text="synthetic",relationship=relation)
            self.assertEqual(len(q),0)
    def test_incomplete_claim_retained_without_fabricated_provenance(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/"q.json"
            q=QuarantineStore(p); c=q.route_incomplete(claim_id="x",text="synthetic")
            self.assertEqual((c.source_id,c.source_locator,c.retrieval_timestamp),("","",""))
            q.save(); self.assertEqual(QuarantineStore(p).get("x"),c)
    def test_spoof_rejected_on_add_and_incomplete_route(self):
        for field in ("epistemic_state","confidence"):
            q=QuarantineStore()
            with self.assertRaises(IncompleteProvenanceError): q.add(self.claim(**{field:"VERIFIED_FACT"}))
            with self.assertRaises(IncompleteProvenanceError): q.route_incomplete(claim_id="x",text="synthetic",**{field:"VERIFIED_FACT"})
            self.assertEqual(len(q),0)
    def test_load_revalidates_without_downgrade(self):
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/"q.json"
            for claim in (self.claim(relationship="FINANCES"), self.claim(epistemic_state="VERIFIED_FACT")):
                p.write_text(json.dumps({"claims":[claim.to_dict()]}))
                with self.assertRaises(IncompleteProvenanceError): QuarantineStore(p)
    def test_canonical_vectors(self):
        self.assertEqual(canonical_sha256({"n":1}),canonical_sha256({"n":1.0}))
        self.assertEqual(canonical_json({"n":-0.0}),'{"n":0}')
        self.assertEqual(canonical_json({"n":1e-7}),'{"n":1e-7}')
        self.assertEqual(canonical_json({"\ue000":1,"\U00010000":2}),'{"\U00010000":2,"\ue000":1}')
    def test_nonfinite_and_duplicate_json_rejected(self):
        for n in (float("nan"),float("inf"),float("-inf")):
            with self.assertRaises(ValueError): canonical_json({"n":n})
        with tempfile.TemporaryDirectory() as temp:
            p=Path(temp)/"x.json"
            for raw in (b'{"n":NaN}',b'{"n":Infinity}',b'{"n":1,"n":2}'):
                p.write_bytes(raw); reg=SourceRegistry()
                with self.assertRaises(ValueError): ingest_file(p,source_id="src",source_locator="fixture://test",retrieval_timestamp="2026-12-21T00:00:00Z",registry=reg)
                self.assertEqual(len(reg),0)
if __name__=="__main__": unittest.main()
