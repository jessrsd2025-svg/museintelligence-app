import React from 'react';
import { BookOpen, ChevronRight, FileCode2, Lock } from 'lucide-react';
import { BUILT_RENDERINGS, COMBINED_MARKDOWN_COUNT } from '../data/appData';
import { formatBytes } from '../data/libraryCatalog';

interface RenderingsPageProps {
  onNavigate: (path: string) => void;
}

export const RenderingsPage: React.FC<RenderingsPageProps> = ({ onNavigate }) => {
  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">Renderings</h1>

      <p className="m-0 text-base">
        Renderings in the <code className="muse-code-inline">Renderings.md</code> canonical format
        (index with anchors, sections, entity/link indexes, rendering notes).
      </p>

      {/* Prominent link into the full Library (§2.3) */}
      <a
        href="/library"
        onClick={(e) => go(e, '/library')}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 py-2.5 text-base font-semibold text-[#9ecbff] no-underline"
      >
        <span className="inline-flex items-center gap-2">
          <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
          Browse all {COMBINED_MARKDOWN_COUNT} documents in the Library
        </span>
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
      </a>

      {/* Two built renderings */}
      <div className="space-y-2.5">
        {BUILT_RENDERINGS.map((rendering) => {
          const docUrl = `/library/doc?id=${encodeURIComponent(`app:${rendering.repoPath}`)}`;
          return (
            <a
              key={rendering.name}
              href={docUrl}
              onClick={(e) => go(e, docUrl)}
              className="muse-card flex min-h-[44px] items-start justify-between gap-3 no-underline hover:bg-[#f8f9fc]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-semibold text-[#0f4c81]">
                  <FileCode2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="break-all">{rendering.name}</span>
                </div>
                <p className="m-0 mt-1 text-sm text-[#333]">{rendering.description}</p>
                <p className="m-0 mt-1 font-mono text-xs text-[#555]">
                  {rendering.repoPath} · {formatBytes(rendering.bytes)} · SOURCE_REPORTED
                </p>
              </div>
              <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
            </a>
          );
        })}
      </div>

      {/* Inert Build button (§2.1, §2.3) */}
      <section className="muse-card bg-[#f9f9f5]">
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-[6px] border border-[#ccc] bg-[#ecece5] px-4 text-sm font-semibold text-[#666] sm:w-auto"
        >
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          Build the example rendering (server only)
        </button>
        <p className="m-0 mt-2 text-xs text-[#555]">
          Runs on the server, not from the phone — use the desktop app to build renderings. The PWA is read-only and never triggers a server-side write.
        </p>
      </section>
    </div>
  );
};
