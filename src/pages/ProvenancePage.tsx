import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { REGISTERED_SOURCES } from '../data/appData';

export const ProvenancePage: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copySha = async (sourceId: string, sha: string) => {
    if (!sha || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedId(sourceId);
      setTimeout(() => setCopiedId((cur) => (cur === sourceId ? null : cur)), 2000);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">Provenance</h1>

      <p className="m-0 text-base">
        Every source object carries a <code className="muse-code-inline">source_id</code>, a stable{' '}
        <code className="muse-code-inline">source_locator</code>, and a UTC{' '}
        <code className="muse-code-inline">retrieval_timestamp</code>. A payload lacking any of the
        three is <code className="muse-code-inline">INCOMPLETE_PROVENANCE</code> and is refused at
        ingest.
      </p>

      {/* Mobile stacked cards (<640px) */}
      <div className="space-y-3 sm:hidden">
        {REGISTERED_SOURCES.map((src) => (
          <article key={src.source_id} className="muse-card space-y-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Source ID</div>
              <div className="mt-0.5">
                <code className="muse-code-inline font-semibold">{src.source_id}</code>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Locator</div>
              <div className="mt-0.5 break-all text-base">{src.source_locator}</div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Retrieved</div>
                <div className="mt-0.5 break-words text-sm">{src.retrieval_timestamp}</div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">
                  Human-reviewed
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#8a6d00]">
                  {src.human_reviewed ? 'yes' : 'no'}
                </div>
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#555]">
                SHA-256 (canonical content)
              </div>
              {src.sha256 ? (
                <div className="mt-1 space-y-1.5">
                  <div className="rounded-[6px] border border-[#ccc] bg-[#f4f4ee] p-2 font-mono text-xs break-all">
                    {src.sha256}
                  </div>
                  <button
                    type="button"
                    onClick={() => void copySha(src.source_id, src.sha256)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#ccc] bg-white px-3 text-sm font-semibold text-[#0f4c81]"
                  >
                    {copiedId === src.source_id ? (
                      <>
                        <Check className="h-4 w-4 text-[#0a6e0a]" aria-hidden="true" />
                        Copied full SHA-256
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Copy SHA-256
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="mt-0.5 text-sm text-[#555]">—</div>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Desktop table (>=640px) */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="muse-table">
          <thead>
            <tr>
              <th>source_id</th>
              <th>locator</th>
              <th>retrieved</th>
              <th>human-reviewed</th>
              <th>sha256 (canonical content)</th>
            </tr>
          </thead>
          <tbody>
            {REGISTERED_SOURCES.map((src) => (
              <tr key={src.source_id}>
                <td>
                  <code className="muse-code-inline">{src.source_id}</code>
                </td>
                <td className="break-all">{src.source_locator}</td>
                <td>{src.retrieval_timestamp}</td>
                <td className="font-bold text-[#8a6d00]">{src.human_reviewed ? 'yes' : 'no'}</td>
                <td className="break-all font-mono text-xs">{src.sha256 || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
