import React, { useEffect, useMemo, useState } from 'react';
import { DatabaseZap, Lock } from 'lucide-react';
import { APP_BASE } from '../utils/basePath';
const inputCls='w-full rounded-[6px] border border-[#c9ced6] bg-white px-3 py-2 text-base text-[#1a1a1a]';
const labelCls='block text-sm font-semibold text-[#1a1a2e]';
const QUEUE_KEY='museintelligence-data-entry-queue-v1';
/** Neo4j-write keywords (2026-12-13): from synthetic receipts/proposals,
 * dated graph counts, five tools. Retrieval keywords only; canonical writes 0. */
const NEO4J_WRITE_KEYWORDS=[
 'keyword-tag:neo4j-write-hash-chained-receipt','hash-chained receipt','receipt_hash','prev_hash','SQLite WAL receipt ledger','COMMITTED','CLEANED','COMMITTED_RECEIPT_PENDING','replay rejected',
 'keyword-tag:neo4j-write-synthetic-proposal','propose_change STAGED','PENDING_E3','proposal_hash','synthetic tenant partition','SyntheticTest','local partition only','tenant isolation','cross-tenant commit rejected','no raw Cypher','canonical Neo4j writes 0',
 'keyword-tag:neo4j-graph-counts-dated-snapshot','1807 nodes 7764 relationships Dec 12 2026 live read','1792 nodes 7743 relationships Dec 8 2026 wiki snapshot','1045 keywords 16 keyphrases','PC-001 types absent','synthetic read-back 2 contractor 0 GSA',
 'keyword-tag:neo4j-write-five-canonical-tools','graph_read','provenance_verify','pc001_audit','propose_change','commit_proposal Gate E3 sole write',
] as const;
const PAPERS=[
 {id:'authorized-stand-in-mcp',title:'The Authorized Stand-In: Governing Graph Intelligence and Tokenized Collateral Pledges via MCP',path:'wiki/papers/authorized-stand-in-mcp.md',keyphrase:'AUTHORIZED_STANDIN_GATE_E3_PC001_PROVENANCE_GRAPH_INTELLIGENCE',keywords:'authorized stand-in, Gate E3, PC-001, provenance, graph intelligence, keyword-tag:in-dialog-model-context-protocol-specification'},
 {id:'svg-mcp-ontology-doctrine',title:'SVG → MCP → Ontology Doctrine',path:'wiki/papers/svg-mcp-ontology-doctrine.md',keyphrase:'SVG_CHECKPOINT_MCP_READ_WRITE_HUGGINGFACE_NEO4J_ONTOLOGY_DOCTRINE',keywords:'SVG checkpoint, MCP Read/Write, HuggingFace, Neo4j, ontology doctrine, keyword-tag:placeholder-svg-semantic-graphics'},
 {id:'five-tools-aave-huggingface',title:'Five Tool Calls for Aave, HuggingFace Has the Rest',path:'wiki/papers/five-tools-aave-huggingface.md',keyphrase:'FIVE_TOOL_AAVE_CALL_HUGGINGFACE_ONTOLOGY_MOAT_CONTRACTOR_COLLATERAL_GATE',keywords:'five tools, Aave, HuggingFace ontology moat, contractor collateral gate, keyword-tag:placeholder-aave-v3-documentation'},
] as const;
type Entry={idempotency_key:string;preview:string};
const stableKey=(s:string)=>{let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return `mid-${(h2>>>0).toString(16).padStart(8,'0')}${(h1>>>0).toString(16).padStart(8,'0')}`;};
const load=():Entry[]=>{try{const p=JSON.parse(localStorage.getItem(QUEUE_KEY)||'[]');return Array.isArray(p)?p.filter(x=>x?.idempotency_key&&x?.preview):[];}catch{return[];}};
/** MuseIntelligence data entry point (staged 2026-12-13): one entry surface
 * for keywords / keyphrases / arXiv-style papers / wiki, routed through MCP
 * Read/Write five tools and JustAskMuse. Local preview + offline queue only;
 * no network, no live writes, commit_proposal disabled until gateway + E3. */
export const MuseIntelligenceDataEntryPanel:React.FC=()=>{
 const [dataType,setDataType]=useState('paper');
 const [operation,setOperation]=useState('propose_change');
 const [paperId,setPaperId]=useState<string>(PAPERS[0].id);
 const paper=PAPERS.find(p=>p.id===paperId)||PAPERS[0];
 const [title,setTitle]=useState(''); const [keywords,setKeywords]=useState('');
 const [keyphrase,setKeyphrase]=useState(''); const [path,setPath]=useState('');
 const [tenant,setTenant]=useState(''); const [source,setSource]=useState('');
 const [originator,setOriginator]=useState(''); const [domainTags,setDomainTags]=useState('');
 const [targetEntities,setTargetEntities]=useState(''); const [evidenceExcerpt,setEvidenceExcerpt]=useState('');
 const [confidence,setConfidence]=useState(''); const [classification,setClassification]=useState('');
 const [hfUri,setHfUri]=useState(''); const [ask,setAsk]=useState('');
 const [e3,setE3]=useState(false); const [entries,setEntries]=useState<Entry[]>(load);
 const [notice,setNotice]=useState('');
 useEffect(()=>{try{localStorage.setItem(QUEUE_KEY,JSON.stringify(entries));}catch{}},[entries]);
 const applyPaper=(id:string)=>{setPaperId(id);const p=PAPERS.find(x=>x.id===id);if(p){setTitle(p.title);setKeywords(p.keywords);setKeyphrase(p.keyphrase);setPath(p.path);setDataType('paper');}};
 const kw=useMemo(()=>keywords.split(',').map(s=>s.trim()).filter(Boolean),[keywords]);
 const payload=useMemo(()=>({
  entry_point:'MuseIntelligence data',data_type:dataType,tool:operation,
  read_write:operation==='propose_change'||operation==='commit_proposal'?'WRITE':'READ',
  tenant:tenant||'NOT SET',title:title||paper.title,keywords:kw.length?kw:paper.keywords.split(',').map(s=>s.trim()),
  converged_keyphrase:keyphrase||paper.keyphrase,wiki_path:path||paper.path,
  svg_mcp_map:'svg-mcp-keyphrases-map.svg',svg_mcp_keyphrase:'NEO4J_SYNTHETIC_PROPOSAL_PENDING_E3_HASH_CHAINED_RECEIPT_FIVE_TOOLS_CANONICAL_WRITES_ZERO',
  neo4j_write_keywords:NEO4J_WRITE_KEYWORDS,neo4j_write_source:'synthetic receipts/proposals + dated graph counts + five tools; canonical Neo4j writes 0',
  provenance_source:source||'NOT SET',
  // Exact Knowledge Intake Hub field names; blank values stay NOT SET, never inferred.
  knowledge_intake:{source_id:source||'NOT SET',originator:originator||'NOT SET',domain_tags:domainTags.split(',').map(s=>s.trim()).filter(Boolean),target_entities:targetEntities.split(',').map(s=>s.trim()).filter(Boolean),evidence_excerpt:evidenceExcerpt||'NOT SET',confidence:confidence||'NOT SET',classification:classification||'NOT SET'},
  huggingface_uri:hfUri||'NOT SET',
  justaskmuse:{conversation:'JustAskMuse',message:ask||'NOT SET',sync_point:'MCP Read/Write above/below SVG'},
  citation_integrity:'keyword-tag:placeholder-* / keyword-tag:in-dialog-* are search terms only — not real arXiv IDs, DOIs, or citations',
  pc001:'fail-closed audit required; never RELATED_TO',gate_e3:e3?'human attested (local)':'PENDING_E3',
  authorization_state:operation==='commit_proposal'||operation==='propose_change'?'PENDING_E3':'READ_ONLY',
  execution_state:'STAGED_LOCAL_PREVIEW',delivery_state:'OFFLINE_QUEUED_LOCAL',retry_safe:true,network_call:false,
  commit_proposal:'DISABLED — gateway transport not live',
 }),[dataType,operation,tenant,title,paper,kw,keyphrase,path,source,originator,domainTags,targetEntities,evidenceExcerpt,confidence,classification,hfUri,ask,e3]);
 const key=useMemo(()=>stableKey(JSON.stringify(payload)),[payload]);
 const preview=useMemo(()=>JSON.stringify({idempotency_key:key,...payload},null,2),[key,payload]);
 const stage=()=>{if(entries.some(e=>e.idempotency_key===key)){setNotice(`Duplicate suppressed — ${key} already queued.`);return;}
  setEntries([...entries,{idempotency_key:key,preview}]);setNotice(`Queued offline under ${key}. No live write.`);};
 return <section className="muse-card space-y-3" aria-labelledby="muse-data-entry">
  <div className="flex items-center gap-2"><DatabaseZap className="h-5 w-5 shrink-0" aria-hidden="true"/><h2 id="muse-data-entry" className="muse-h2 m-0">MuseIntelligence data — entry point</h2></div>
  <p className="m-0 text-base">Keywords, keyphrases, arXiv-style papers, and wiki — entered once, routed through MCP Read/Write and JustAskMuse. Agents propose, humans authorize, every action leaves a receipt.</p>
  <figure className="m-0"><img src={`${APP_BASE}/svg-mcp-keyphrases-map.svg`} alt="jessrsd_svg MCP Keyphrases Map: Read above SVG checkpoint, Write and JustAskMuse below, five canonical MCP tools, canonical Neo4j writes zero" className="w-full rounded" loading="lazy"/><figcaption className="text-sm">jessrsd_svg MCP — Keyphrases Map (staged, not deployed). SVG checkpoint, never canonical truth.</figcaption></figure>
  <p className="m-0 text-sm">Neo4j-write keywords staged with every entry: hash-chained receipt, synthetic proposal STAGED/PENDING_E3, dated graph counts (1,807/7,764 Dec 12 live read; 1,792/7,743 Dec 8 snapshot), five tools graph_read/provenance_verify/pc001_audit/propose_change/commit_proposal. Canonical Neo4j writes: 0.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <div><label className={labelCls} htmlFor="mid-type">Data type</label><select id="mid-type" className={inputCls} value={dataType} onChange={e=>setDataType(e.target.value)}>{['keyword','keyphrase','paper','wiki'].map(t=><option key={t} value={t}>{t}</option>)}</select></div>
   <div><label className={labelCls} htmlFor="mid-tool">MCP Read/Write tool</label><select id="mid-tool" className={inputCls} value={operation} onChange={e=>setOperation(e.target.value)}>{['graph_read','provenance_verify','pc001_audit','propose_change','commit_proposal'].map(t=><option key={t} value={t}>{t}</option>)}</select></div>
   <div><label className={labelCls} htmlFor="mid-paper">Paper / wiki preset</label><select id="mid-paper" className={inputCls} value={paperId} onChange={e=>applyPaper(e.target.value)}>{PAPERS.map(p=><option key={p.id} value={p.id}>{p.path}</option>)}</select></div>
   <div><label className={labelCls} htmlFor="mid-tenant">Tenant / firm</label><input id="mid-tenant" className={inputCls} value={tenant} onChange={e=>setTenant(e.target.value)} placeholder="firm tenant id"/></div>
  </div>
  <div><label className={labelCls} htmlFor="mid-title">Title</label><input id="mid-title" className={inputCls} value={title} onChange={e=>setTitle(e.target.value)} placeholder={paper.title}/></div>
  <div><label className={labelCls} htmlFor="mid-keywords">Keywords (comma-separated; placeholder IDs as keyword-tags only)</label><textarea id="mid-keywords" className={inputCls} rows={2} value={keywords} onChange={e=>setKeywords(e.target.value)} placeholder={paper.keywords}/></div>
  <div className="grid gap-3 sm:grid-cols-2">
   <div><label className={labelCls} htmlFor="mid-keyphrase">Converged keyphrase</label><input id="mid-keyphrase" className={inputCls} value={keyphrase} onChange={e=>setKeyphrase(e.target.value)} placeholder={paper.keyphrase}/></div>
   <div><label className={labelCls} htmlFor="mid-path">Wiki / paper path</label><input id="mid-path" className={inputCls} value={path} onChange={e=>setPath(e.target.value)} placeholder={paper.path}/></div>
   <div><label className={labelCls} htmlFor="mid-source">Provenance source URI</label><input id="mid-source" className={inputCls} value={source} onChange={e=>setSource(e.target.value)} placeholder="https://…" inputMode="url"/></div>
   <div><label className={labelCls} htmlFor="mid-hf">Hugging Face URI</label><input id="mid-hf" type="url" className={inputCls} value={hfUri} onChange={e=>setHfUri(e.target.value)} placeholder="https://huggingface.co/…" inputMode="url"/></div>
  </div>
  <fieldset className="space-y-3 rounded-[6px] border border-[#c9ced6] p-3">
   <legend className="px-1 text-sm font-semibold text-[#1a1a2e]">Knowledge Intake Hub contract</legend>
   <p className="m-0 text-xs text-[#555]">Canonical field names are preserved. Values are not inferred from tenant, paper metadata, or model output.</p>
   <div className="grid gap-3 sm:grid-cols-2">
    <div><label className={labelCls} htmlFor="mid-originator">originator</label><input id="mid-originator" className={inputCls} value={originator} onChange={e=>setOriginator(e.target.value)} placeholder="source publisher / submitting originator"/></div>
    <div><label className={labelCls} htmlFor="mid-domain-tags">domain_tags (comma-separated)</label><input id="mid-domain-tags" className={inputCls} value={domainTags} onChange={e=>setDomainTags(e.target.value)} placeholder="acquisition, provenance"/></div>
    <div><label className={labelCls} htmlFor="mid-target-entities">target_entities (comma-separated)</label><input id="mid-target-entities" className={inputCls} value={targetEntities} onChange={e=>setTargetEntities(e.target.value)} placeholder="entity identifiers"/></div>
    <div><label className={labelCls} htmlFor="mid-confidence">confidence</label><input id="mid-confidence" className={inputCls} value={confidence} onChange={e=>setConfidence(e.target.value)} placeholder="source-supplied value; not inferred"/></div>
    <div><label className={labelCls} htmlFor="mid-classification">classification</label><input id="mid-classification" className={inputCls} value={classification} onChange={e=>setClassification(e.target.value)} placeholder="source / handling classification"/></div>
   </div>
   <div><label className={labelCls} htmlFor="mid-evidence-excerpt">evidence_excerpt</label><textarea id="mid-evidence-excerpt" className={inputCls} rows={3} value={evidenceExcerpt} onChange={e=>setEvidenceExcerpt(e.target.value)} placeholder="verbatim source excerpt"/></div>
   <p className="m-0 text-xs text-[#555]">source_id uses the existing Provenance source URI field above. All seven contract keys are emitted in the staged preview; unset scalar fields remain NOT SET and lists remain empty.</p>
  </fieldset>
  <div><label className={labelCls} htmlFor="mid-ask">JustAskMuse</label><textarea id="mid-ask" className={inputCls} rows={2} value={ask} onChange={e=>setAsk(e.target.value)} placeholder="Ask Muse to read, verify, audit, or propose this entry…"/></div>
  <label className="flex min-h-[44px] items-center gap-2 text-base"><input type="checkbox" checked={e3} onChange={e=>setE3(e.target.checked)} className="h-5 w-5"/>Human Supervisor Gate E3 review requested</label>
  <p className="m-0 text-sm">Idempotency key: <code>{key}</code> — stable for this exact entry; offline queue dedupes retries. Placeholder IDs stay keyword-tags, never real citations.</p>
  <div className="flex flex-wrap gap-2">
   <button type="button" className="min-h-[44px] rounded-[6px] bg-[#1a1a2e] px-4 font-semibold text-[#9ecbff]" onClick={stage}>Stage data entry</button>
   <button type="button" disabled aria-disabled="true" title="Gateway transport not live" className="min-h-[44px] cursor-not-allowed rounded-[6px] border px-4 font-semibold text-[#777]"><Lock className="mr-1 inline h-4 w-4" aria-hidden="true"/>commit_proposal (E3, disabled)</button>
  </div>
  {notice&&<p className="m-0 text-sm" aria-live="polite">{notice}</p>}
  {entries.map(e=><pre key={e.idempotency_key} className="overflow-x-auto rounded bg-[#f1f3f6] p-3 text-sm" aria-live="polite">{e.preview}</pre>)}
 </section>;
};
