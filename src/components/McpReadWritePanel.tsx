import React, { useMemo, useState } from 'react';
import { Database, FileSearch, ShieldCheck, PenLine, Lock } from 'lucide-react';

/**
 * MCP Read/Write data entry points (staged, 2026-12-13).
 * READ panel sits above the jessrsd_svg, WRITE panel below it.
 * No network calls, no live writes: forms stage a local preview only.
 * Commit stays disabled until Gate E3 + gateway transport are live.
 * Five canonical tools: graph_read, provenance_verify, pc001_audit,
 * propose_change (stages only), commit_proposal (Gate E3 only).
 */
const inputCls = 'w-full rounded-[6px] border border-[#c9ced6] bg-white px-3 py-2 text-base text-[#1a1a1a]';
const labelCls = 'block text-sm font-semibold text-[#1a1a2e]';

export const McpReadPanel: React.FC = () => {
  const [tenant, setTenant] = useState('');
  const [tool, setTool] = useState('graph_read');
  const [hfUri, setHfUri] = useState('');
  const [query, setQuery] = useState('');
  const [staged, setStaged] = useState<string | null>(null);
  const preview = useMemo(() => JSON.stringify({
    tool, tenant: tenant || 'NOT SET', huggingface_uri: hfUri || 'NOT SET', input: query || 'NOT SET',
    authorization_state: 'READ_ONLY', execution_state: 'STAGED_LOCAL_PREVIEW',
  }, null, 2), [tool, tenant, hfUri, query]);
  return (
    <section className="muse-card space-y-3" aria-labelledby="mcp-read">
      <div className="flex items-center gap-2">
        <Database className="h-5 w-5 shrink-0" aria-hidden="true" />
        <h2 id="mcp-read" className="muse-h2 m-0">MCP READ — data entry</h2>
      </div>
      <p className="m-0 text-base">Hugging Face ontology retrieval, governed. Read tools never mutate the graph.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={labelCls} htmlFor="mcp-tenant-r">Tenant / firm</label>
          <input id="mcp-tenant-r" className={inputCls} value={tenant} onChange={e => setTenant(e.target.value)} placeholder="firm tenant id" autoComplete="organization" /></div>
        <div><label className={labelCls} htmlFor="mcp-tool-r">Read tool</label>
          <select id="mcp-tool-r" className={inputCls} value={tool} onChange={e => setTool(e.target.value)}>
            <option value="graph_read">graph_read</option>
            <option value="provenance_verify">provenance_verify</option>
            <option value="pc001_audit">pc001_audit</option>
          </select></div>
      </div>
      <div><label className={labelCls} htmlFor="mcp-hf-uri-r">Hugging Face URI (model / dataset / Space)</label>
        <input id="mcp-hf-uri-r" type="url" className={inputCls} value={hfUri} onChange={e => setHfUri(e.target.value)} placeholder="https://huggingface.co/…" inputMode="url" autoComplete="off" /></div>
      <div><label className={labelCls} htmlFor="mcp-query">Query / source locator / audit scope</label>
        <textarea id="mcp-query" className={inputCls} rows={3} value={query} onChange={e => setQuery(e.target.value)} placeholder="keyphrase, post id, source URI…" /></div>
      <button type="button" className="min-h-[44px] rounded-[6px] bg-[#1a1a2e] px-4 font-semibold text-[#9ecbff]"
        onClick={() => setStaged(preview)}>
        <FileSearch className="mr-1 inline h-4 w-4" aria-hidden="true" /> Stage READ preview
      </button>
      {staged && <pre className="overflow-x-auto rounded bg-[#f1f3f6] p-3 text-sm" aria-live="polite">{staged}</pre>}
    </section>
  );
};

export const McpWritePanel: React.FC = () => {
  const [tenant, setTenant] = useState('');
  const [proposal, setProposal] = useState('');
  const [source, setSource] = useState('');
  const [hfUri, setHfUri] = useState('');
  const [e3, setE3] = useState(false);
  const [staged, setStaged] = useState<string | null>(null);
  const preview = useMemo(() => JSON.stringify({
    tool: 'propose_change', tenant: tenant || 'NOT SET',
    proposal: proposal || 'NOT SET', provenance_source: source || 'NOT SET', huggingface_uri: hfUri || 'NOT SET',
    pc001: 'audit required before commit', gate_e3: e3 ? 'human attested (local)' : 'PENDING_E3',
    authorization_state: 'PENDING_E3', execution_state: 'STAGED',
    commit_proposal: 'DISABLED — gateway transport not live',
  }, null, 2), [tenant, proposal, source, hfUri, e3]);
  return (
    <section className="muse-card space-y-3" aria-labelledby="mcp-write">
      <div className="flex items-center gap-2">
        <PenLine className="h-5 w-5 shrink-0" aria-hidden="true" />
        <h2 id="mcp-write" className="muse-h2 m-0">MCP WRITE — propose, humans authorize</h2>
      </div>
      <p className="m-0 text-base">Call for tools: propose_change stages only. commit_proposal is Gate E3 only, PC-001 fail-closed, every action leaves a receipt.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className={labelCls} htmlFor="mcp-tenant-w">Tenant / firm</label>
          <input id="mcp-tenant-w" className={inputCls} value={tenant} onChange={e => setTenant(e.target.value)} placeholder="firm tenant id" autoComplete="organization" /></div>
        <div><label className={labelCls} htmlFor="mcp-source">Provenance source URI</label>
          <input id="mcp-source" className={inputCls} value={source} onChange={e => setSource(e.target.value)} placeholder="https://…" inputMode="url" /></div>
      </div>
      <div><label className={labelCls} htmlFor="mcp-hf-uri-w">Hugging Face URI (model / dataset / Space)</label>
        <input id="mcp-hf-uri-w" type="url" className={inputCls} value={hfUri} onChange={e => setHfUri(e.target.value)} placeholder="https://huggingface.co/…" inputMode="url" autoComplete="off" /></div>
      <div><label className={labelCls} htmlFor="mcp-proposal">Proposed change (typed intent, no raw Cypher)</label>
        <textarea id="mcp-proposal" className={inputCls} rows={3} value={proposal} onChange={e => setProposal(e.target.value)} placeholder="node / relationship / property intent…" /></div>
      <label className="flex min-h-[44px] items-center gap-2 text-base">
        <input type="checkbox" checked={e3} onChange={e => setE3(e.target.checked)} className="h-5 w-5" />
        <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Human Supervisor Gate E3 review requested
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-[44px] rounded-[6px] bg-[#1a1a2e] px-4 font-semibold text-[#9ecbff]"
          onClick={() => setStaged(preview)}>Stage proposal preview</button>
        <button type="button" disabled aria-disabled="true" title="Gateway transport not live"
          className="min-h-[44px] cursor-not-allowed rounded-[6px] border px-4 font-semibold text-[#777]">
          <Lock className="mr-1 inline h-4 w-4" aria-hidden="true" /> commit_proposal (E3, disabled)
        </button>
      </div>
      {staged && <pre className="overflow-x-auto rounded bg-[#f1f3f6] p-3 text-sm" aria-live="polite">{staged}</pre>}
    </section>
  );
};
