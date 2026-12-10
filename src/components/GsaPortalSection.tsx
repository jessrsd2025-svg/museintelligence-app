import React, { useState } from 'react';
import { APP_BASE } from '../utils/basePath';

const POSTURE = [
  ['Neo4j Knowledge Graph','1,792 Nodes / 7,743 Rels','Live point-in-time snapshot'],
  ['Verification Gates','16 PASS / 2 MANUAL','2 manual gates require human review'],
  ['Policy Control PC-001','Fail-Closed','Halts output on failed precondition'],
  ['Hugging Face Boundary','Retrieval Only','Never evidentiary authority'],
  ['Audit Integrity Layer','Blockchain Notary','Tamper-evident hash receipts'],
  ['Digital Twin Scope','Same-PIID Digital Twin','Single entry scoped to touchpoints served'],
  ['Policy Alignment','EO 14412 Roadmap','Planned alignment roadmap item'],
];
const CARDS = [
  ['GSA VFRI Response','SUBMISSION','Submitted Dec 8–9, 2026','Primary VFRI response transmitted to al.munoz@gsa.gov prior to the Dec 10, 2026 3:00 PM EST deadline. Records submission scope, ICD 203 tradecraft posture, and milestone status only (no GSA endorsement).','Review VFRI Response','/gsa#vfri-response'],
  ['White Sheets','TECHNICAL BRIEFS','ICD 203 Reference','Concise technical and governance white sheets detailing PC-001 fail-closed enforcement, evidentiary separation rules (HF retrieval only, never evidence), and analytic sourcing standards.','Open White Sheets','/gsa#white-sheets'],
  ['VFRI Supplement','SUPPLEMENT','16 PASS / 2 MANUAL','Supporting verification tables, test-gate inventory documenting 16 automated PASS and 2 MANUAL human-review gates, and touchpoint boundary matrices.','Inspect Supplement','/gsa#vfri-supplement'],
  ['VFRI Addendum','ADDENDUM','EO 14412 Roadmap','Supplemental disclosures covering EO 14412 roadmap alignment, post-submission clarifications, scope boundaries, and non-endorsement terms.','Read Addendum','/gsa#vfri-addendum'],
  ['Knowledge Graph (Neo4j Live)','LIVE SNAPSHOT','1,792 Nodes • 7,743 Rels','Point-in-time live Neo4j graph view linking artifacts, PIIDs, verification gates, and source provenance. Inspect graph topology and relationship lineage.','Explore Graph','/gsa#knowledge-graph'],
  ['Interactive Demo & /gsa Workspace','WALKTHROUGH','OODA Integrated','Guided evaluation walkthrough connecting the full /gsa page to MuseIntelligence ICD203 Dashboard views: Observe, Orient, Decide, Act, Live Feed, and Library.','Launch GSA Demo','/gsa'],
  ['Repository Docs (AGENTS / Skills / Wiki)','REPO DOCS','Operational Specs','Source repository documentation covering AGENTS operational contracts, Skills execution specifications, and project Wiki architecture notes.','Open Repo Docs','/library'],
  ['Digital Twin Stack','ARCHITECTURE','Same-PIID Scoped','Technical blueprint of the same-PIID digital twin stack: single entry scoped strictly to touchpoints served, PC-001 fail-closed gating, HF retrieval-only layer, and blockchain tamper-evident notary.','View Stack Spec','/gsa#digital-twin-stack'],
];

export const GsaPortalSection: React.FC<{onNavigate:(p:string)=>void}> = ({onNavigate}) => {
  const [show,setShow]=useState(true);
  const go=(e:React.MouseEvent,path:string)=>{e.preventDefault();onNavigate(path.split('#')[0]);};
  return (
    <section id="gsa-portal-section" aria-labelledby="gsa-portal-heading" className="muse-card mb-3 border-[#1a1a2e] bg-[#f8f9fc]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold tracking-wide">GSA EVALUATOR PORTAL • MUSEINTELLIGENCE ICD203</span>
        <span className="rounded-full bg-[#fff3cd] px-2 py-1 text-xs font-bold">VFRI SUBMISSION MILESTONE: DEC 8–9, 2026 (NO GSA ENDORSEMENT)</span>
        <a href={`${APP_BASE}/gsa`} onClick={e=>go(e,'/gsa')} className="font-semibold">Open Full /gsa Workspace →</a>
      </div>
      <h2 id="gsa-portal-heading" className="muse-h2 mt-3">GSA VFRI Evaluation &amp; Verification Portal</h2>
      <p>Direct post-install landing surface for General Services Administration reviewers evaluating the MuseIntelligence ICD203 submission. Use this portal to inspect the VFRI response package, supporting technical artifacts, live point-in-time knowledge graph topology, digital twin architecture, and repository documentation, or transition directly into the Observe / Orient / Decide / Act workflow, Live Feed, Library, and full <code>/gsa</code> page.</p>
      <div role="note" className="my-3 rounded border-l-4 border-[#b58900] bg-[#fffdf2] p-3 text-sm">
        <strong>Submission Milestone Only — No Endorsement:</strong> VFRI response package submitted December 8–9, 2026 to <a href="mailto:al.munoz@gsa.gov">al.munoz@gsa.gov</a> ahead of the December 10, 2026 3:00 PM EST deadline. Publication of this portal documents a vendor submission milestone only and does not represent GSA endorsement, selection, approval, or award.
      </div>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold uppercase">System Posture &amp; Boundary Disclosures (Point-in-time snapshot)</h3>
        <button type="button" aria-expanded={show} onClick={()=>setShow(!show)} className="text-xs underline">{show?'Hide Telemetry Strip':'Show Telemetry Strip'}</button>
      </div>
      {show && <div className="my-3 grid grid-cols-1 gap-2 sm:grid-cols-2">{POSTURE.map(m=>(
        <div key={m[0]} className={(m[0].includes('Neo4j')||m[0].includes('Hugging Face'))?'rounded border-2 border-[#1a73e8] bg-[#e8f0fe] p-2 shadow':'rounded border bg-white p-2'}><div className="text-xs uppercase text-gray-600">{m[0]}</div><div className="font-bold">{m[1]}</div><div className="text-sm">{m[2]}</div></div>))}
      </div>}
      <p className="my-2 rounded bg-[#e8f0fe] p-2 text-sm font-semibold">Digital Hugging Face retrieval + Neo4j knowledge graph — highlighted: Hugging Face performs retrieval only, never evidence; Neo4j live point-in-time 1,792 nodes / 7,743 relationships.</p>
      <h3 className="muse-h2">Submission Artifacts, Live Graph &amp; Technical Stack</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {CARDS.map(c=>(
          <article key={c[0]} className={c[0].includes('Knowledge Graph')?'rounded border-2 border-[#1a73e8] bg-[#e8f0fe] p-3 shadow':'rounded border bg-white p-3'}>
            <div className="flex justify-between text-xs font-bold"><span>{c[1]}</span><span>{c[2]}</span></div>
            <h4 className="mt-1 font-bold">{c[0]}</h4><p className="text-sm">{c[3]}</p>
            <a href={`${APP_BASE}${c[5]}`} onClick={e=>go(e,c[5])} className="font-semibold">{c[4]} →</a>
          </article>))}
      </div>
      <footer className="mt-3 border-t pt-2 text-xs">
        <strong>Boundary Notice:</strong> Metrics shown reflect a live point-in-time snapshot (1,792 Neo4j nodes; 7,743 relationships; 16 PASS / 2 MANUAL verification gates). Hugging Face components perform retrieval only and are never treated as evidence. Blockchain functions exclusively as a tamper-evident notary. Single-entry capabilities apply strictly to touchpoints served within the same-PIID digital twin scope. EO 14412 items represent roadmap objectives. Submission to al.munoz@gsa.gov (Dec 8–9, 2026; deadline Dec 10, 2026 3:00 PM EST) is a submission milestone only with no GSA endorsement.
      </footer>
    </section>
  );
};
export default GsaPortalSection;
