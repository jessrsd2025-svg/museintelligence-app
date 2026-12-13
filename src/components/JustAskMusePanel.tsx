import React, { useEffect, useMemo, useState } from 'react';
import { MessagesSquare, Lock } from 'lucide-react';
const inputCls='w-full rounded-[6px] border border-[#c9ced6] bg-white px-3 py-2 text-base text-[#1a1a1a]';
const labelCls='block text-sm font-semibold text-[#1a1a2e]';
const QUEUE_KEY='justaskmuse-offline-queue-v1';
type Turn={idempotency_key:string;preview:string};
/** Stable idempotency key: deterministic content hash (cyrb53, two seeds).
 * Same canonical payload => same key across retries, reloads, offline queueing.
 * No timestamp/random, so a re-staged turn dedupes instead of double-committing. */
const stableKey=(canonical:string):string=>{
 const hash=(seed:number)=>{let h1=0xdeadbeef^seed,h2=0x41c6ce57^seed;
  for(let i=0;i<canonical.length;i++){const ch=canonical.charCodeAt(i);
   h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677);}
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);
  h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);
  return (h2>>>0).toString(16).padStart(8,'0')+(h1>>>0).toString(16).padStart(8,'0');};
 return `jam-${hash(0)}${hash(0x9e3779b9)}`;};
const loadQueue=():Turn[]=>{try{const raw=localStorage.getItem(QUEUE_KEY);
 const parsed=raw?JSON.parse(raw):[];return Array.isArray(parsed)?parsed.filter(t=>t&&typeof t.idempotency_key==='string'&&typeof t.preview==='string'):[];}catch{return[];}};
/** JustAskMuse sync point (staged): contractor/GSA agentic helper conversation
 * at MCP Read/Write entry points, HF->Neo4j ontology moat, Aave collateral context.
 * Local preview only, no network/live writes. Five tools, E3, PC-001.
 * Offline/idempotency (Gemini correction): turns queue in localStorage under a
 * stable content-derived idempotency_key; re-staging/retrying the same payload
 * is a no-op duplicate, safe to replay when transport comes live. */
export const JustAskMusePanel: React.FC=()=>{
 const [role,setRole]=useState('contractor'); const [tenant,setTenant]=useState('');
 const [tool,setTool]=useState('graph_read'); const [hfUri,setHfUri]=useState('');
 const [aave,setAave]=useState(''); const [message,setMessage]=useState('');
 const [turns,setTurns]=useState<Turn[]>(loadQueue);
 const [notice,setNotice]=useState('');
 useEffect(()=>{try{localStorage.setItem(QUEUE_KEY,JSON.stringify(turns));}catch{/* storage unavailable: queue stays in-memory */}},[turns]);
 const payload=useMemo(()=>({conversation:'JustAskMuse',sync_point:'app MCP Read/Write entry points (above/below SVG)',role,tenant:tenant||'NOT SET',tool,huggingface_uri:hfUri||'NOT SET',aave_context:aave||'NOT SET',message:message||'NOT SET',ontology:'HuggingFace -> Neo4j moat: embeddings retrieval only, provenance evidence',authorization_state:tool==='commit_proposal'?'PENDING_E3':'READ_OR_PROPOSE_ONLY',execution_state:'STAGED_LOCAL_PREVIEW',network_call:false}),[role,tenant,tool,hfUri,aave,message]);
 const idempotencyKey=useMemo(()=>stableKey(JSON.stringify(payload)),[payload]);
 const preview=useMemo(()=>JSON.stringify({idempotency_key:idempotencyKey,delivery_state:'OFFLINE_QUEUED_LOCAL',retry_safe:true,...payload},null,2),[idempotencyKey,payload]);
 const stage=()=>{if(turns.some(t=>t.idempotency_key===idempotencyKey)){setNotice(`Duplicate suppressed — ${idempotencyKey} already queued (idempotent retry).`);return;}
  setTurns([...turns,{idempotency_key:idempotencyKey,preview}]);setNotice(`Queued offline under ${idempotencyKey}.`);};
 return <section className="muse-card space-y-3" aria-labelledby="justaskmuse">
  <div className="flex items-center gap-2"><MessagesSquare className="h-5 w-5" aria-hidden="true"/><h2 id="justaskmuse" className="muse-h2 m-0">JustAskMuse — your agentic helper</h2></div>
  <p className="m-0 text-base">Contractor and GSA sync point. Ask Muse here; conversation turns stage governed tool calls in the HuggingFace to Neo4j ontology moat. Aave collateral context rides the same five tools. Agents propose, humans authorize, every action leaves a receipt.</p>
  <div className="grid gap-3 sm:grid-cols-2">
   <div><label className={labelCls} htmlFor="jam-role">I am</label><select id="jam-role" className={inputCls} value={role} onChange={e=>setRole(e.target.value)}><option value="contractor">Contractor firm</option><option value="gsa">GSA reviewer</option></select></div>
   <div><label className={labelCls} htmlFor="jam-tenant">Tenant / firm</label><input id="jam-tenant" className={inputCls} value={tenant} onChange={e=>setTenant(e.target.value)} placeholder="firm tenant id"/></div>
   <div><label className={labelCls} htmlFor="jam-tool">Call for tool</label><select id="jam-tool" className={inputCls} value={tool} onChange={e=>setTool(e.target.value)}>{['graph_read','provenance_verify','pc001_audit','propose_change','commit_proposal'].map(t=><option key={t} value={t}>{t}</option>)}</select></div>
   <div><label className={labelCls} htmlFor="jam-hf">Hugging Face URI</label><input id="jam-hf" type="url" className={inputCls} value={hfUri} onChange={e=>setHfUri(e.target.value)} placeholder="https://huggingface.co/…"/></div>
  </div>
  <div><label className={labelCls} htmlFor="jam-aave">Aave collateral context (SVG layer)</label><input id="jam-aave" className={inputCls} value={aave} onChange={e=>setAave(e.target.value)} placeholder="position / pledge / eligibility claim — synthetic until accepted"/></div>
  <div><label className={labelCls} htmlFor="jam-msg">Ask Muse</label><textarea id="jam-msg" className={inputCls} rows={3} value={message} onChange={e=>setMessage(e.target.value)} placeholder="What should Muse read, verify, audit, or propose?"/></div>
  <p className="m-0 text-sm">Idempotency key: <code>{idempotencyKey}</code> — stable for this exact payload; offline turns queue locally and dedupe on retry.</p>
  <div className="flex flex-wrap gap-2">
   <button type="button" className="min-h-[44px] rounded-[6px] bg-[#1a1a2e] px-4 font-semibold text-[#9ecbff]" onClick={stage}>Stage conversation turn</button>
   <button type="button" disabled aria-disabled="true" className="min-h-[44px] cursor-not-allowed rounded-[6px] border px-4 font-semibold text-[#777]"><Lock className="mr-1 inline h-4 w-4"/>commit_proposal (E3, disabled)</button>
  </div>
  {notice&&<p className="m-0 text-sm" aria-live="polite">{notice}</p>}
  {turns.map(t=><pre key={t.idempotency_key} className="overflow-x-auto rounded bg-[#f1f3f6] p-3 text-sm" aria-live="polite">{t.preview}</pre>)}
 </section>;
};
