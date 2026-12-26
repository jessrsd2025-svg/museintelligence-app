import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, List, Search } from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';

interface AgentsSection {
  id: string;
  heading: string;
  body: string;
  isSection15Index: boolean;
  tableHeaders?: string[];
  tableRows?: string[][];
  proseBeforeTable?: string;
  proseAfterTable?: string;
}

function parsePipeTable(lines: string[]): {
  headers: string[];
  rows: string[][];
  before: string;
  after: string;
} | null {
  let tableStart = -1;
  let tableEnd = -1;

  for (let i = 0; i < lines.length - 1; i++) {
    const line = lines[i].trim();
    const next = lines[i + 1].trim();
    if (line.startsWith('|') && next.startsWith('|') && /^\|[\s:|-]+\|/.test(next)) {
      tableStart = i;
      tableEnd = i + 2;
      while (tableEnd < lines.length && lines[tableEnd].trim().startsWith('|')) {
        tableEnd++;
      }
      if (tableEnd - tableStart >= 20) {
        break;
      }
      tableStart = -1;
    }
  }

  if (tableStart === -1) return null;

  const splitRow = (raw: string): string[] => {
    const trimmed = raw.trim().replace(/^\|/, '').replace(/\|$/, '');
    return trimmed.split('|').map((c) => c.trim());
  };

  const headers = splitRow(lines[tableStart]);
  const rows: string[][] = [];
  for (let i = tableStart + 2; i < tableEnd; i++) {
    const cells = splitRow(lines[i]);
    if (cells.length > 0 && cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }

  return {
    headers,
    rows,
    before: lines.slice(0, tableStart).join('\n').trim(),
    after: lines.slice(tableEnd).join('\n').trim(),
  };
}

function splitAgentsIntoSections(markdown: string): {
  preamble: string;
  sections: AgentsSection[];
} {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const preambleLines: string[] = [];
  const rawSections: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } | null = null;
  let inCodeFence = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCodeFence = !inCodeFence;
    }
    if (!inCodeFence && /^##\s+/.test(line)) {
      if (current) rawSections.push(current);
      current = { heading: line.replace(/^##\s+/, '').trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    } else {
      preambleLines.push(line);
    }
  }
  if (current) rawSections.push(current);

  const sections: AgentsSection[] = rawSections.map((sec, idx) => {
    const body = sec.lines.join('\n').trim();
    const id = `agents-sec-${idx + 1}`;
    const maybeLargeTable =
      sec.lines.length > 40 || /15\.|index|source/i.test(sec.heading)
        ? parsePipeTable(sec.lines)
        : null;

    if (maybeLargeTable && maybeLargeTable.rows.length >= 20) {
      return {
        id,
        heading: sec.heading,
        body,
        isSection15Index: true,
        tableHeaders: maybeLargeTable.headers,
        tableRows: maybeLargeTable.rows,
        proseBeforeTable: maybeLargeTable.before,
        proseAfterTable: maybeLargeTable.after,
      };
    }

    return {
      id,
      heading: sec.heading,
      body,
      isSection15Index: false,
    };
  });

  return { preamble: preambleLines.join('\n').trim(), sections };
}

const ROWS_PER_PAGE = 20;

interface AgentsConstitutionViewerProps {
  markdown: string;
  onNavigate?: (path: string) => void;
  docRepo?: 'app' | 'library';
  docPath?: string;
}

export const AgentsConstitutionViewer: React.FC<AgentsConstitutionViewerProps> = ({
  markdown,
  onNavigate,
  docRepo,
  docPath,
}) => {
  const { preamble, sections } = useMemo(() => splitAgentsIntoSections(markdown), [markdown]);

  const [docQuery, setDocQuery] = useState('');
  const [tocOpen, setTocOpen] = useState(true);
  const [openSectionIds, setOpenSectionIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (sections[0]) initial[sections[0].id] = true;
    return initial;
  });

  // Dedicated search & pagination for the 580-row §15 Source Index
  const [indexQuery, setIndexQuery] = useState('');
  const [indexFilterTouched, setIndexFilterTouched] = useState(false);
  const [indexPage, setIndexPage] = useState(1);

  const effectiveIndexQuery = indexFilterTouched ? indexQuery : docQuery;

  const normalizedDocQuery = docQuery.trim().toLowerCase();

  const visibleSections = useMemo(() => {
    if (!normalizedDocQuery) return sections;
    return sections.filter(
      (s) =>
        s.heading.toLowerCase().includes(normalizedDocQuery) ||
        s.body.toLowerCase().includes(normalizedDocQuery)
    );
  }, [sections, normalizedDocQuery]);

  const toggleSection = (id: string) => {
    setOpenSectionIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpToSection = (id: string) => {
    setOpenSectionIds((prev) => ({ ...prev, [id]: true }));
    setTocOpen(false);
    setTimeout(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const s of sections) next[s.id] = true;
    setOpenSectionIds(next);
  };

  const collapseAll = () => {
    setOpenSectionIds({});
  };

  return (
    <div className="space-y-4">
      {/* Structured reader banner */}
      <div className="muse-card bg-[#f4f7fc] border-[#1a1a2e]">
        <p className="m-0 text-sm font-semibold text-[#1a1a2e]">
          Structured Constitution Reader — AGENTS.md ({sections.length} sections, paginated §15 source index)
        </p>
        <p className="m-0 mt-1 text-sm text-[#333]">
          Use the table of contents, collapsible sections, or in-document search below to navigate without a single 207 KB scroll.
        </p>
      </div>

      {/* In-document search */}
      <div className="muse-card">
        <label htmlFor="agents-doc-search" className="mb-1.5 block text-sm font-bold text-[#1a1a2e]">
          Search inside AGENTS.md
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#555]"
            aria-hidden="true"
          />
          <input
            id="agents-doc-search"
            type="search"
            value={docQuery}
            onChange={(e) => setDocQuery(e.target.value)}
            placeholder="Filter sections or terms (e.g. AEQUITAS, PC-001, Neo4j)…"
            className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white py-2 pr-3 pl-9 text-base text-[#1a1a1a]"
          />
        </div>
        {normalizedDocQuery && (
          <p className="m-0 mt-2 text-sm text-[#555]">
            Showing {visibleSections.length} of {sections.length} matching section(s).
          </p>
        )}
      </div>

      {/* Table of contents / section jump list */}
      <div className="muse-card">
        <button
          type="button"
          onClick={() => setTocOpen((o) => !o)}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left font-bold text-[#1a1a2e]"
          aria-expanded={tocOpen}
        >
          <span className="inline-flex items-center gap-2">
            <List className="h-5 w-5 shrink-0" aria-hidden="true" />
            Table of Contents ({sections.length} sections)
          </span>
          {tocOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
        </button>

        {tocOpen && (
          <div className="mt-2 border-t border-[#ddd] pt-2">
            <div className="mb-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="min-h-[44px] rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#1a1a2e]"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="min-h-[44px] rounded-[6px] border border-[#ccc] bg-[#fdfdf8] px-3 text-sm font-semibold text-[#1a1a2e]"
              >
                Collapse all
              </button>
            </div>
            <ol className="m-0 list-none space-y-1.5 p-0">
              {sections.map((sec) => (
                <li key={sec.id}>
                  <button
                    type="button"
                    onClick={() => jumpToSection(sec.id)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[6px] border border-[#eee] bg-[#fdfdf8] px-3 py-2 text-left text-sm font-medium text-[#0f4c81] hover:bg-[#eef4fb]"
                  >
                    <span className="break-words">{sec.heading}</span>
                    {sec.isSection15Index && sec.tableRows && (
                      <span className="shrink-0 rounded bg-[#1a1a2e] px-2 py-0.5 text-xs font-semibold text-[#9ecbff]">
                        {sec.tableRows.length} rows
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {/* Document Preamble */}
      {preamble && !normalizedDocQuery && (
        <div className="muse-card">
          <MarkdownRenderer
            markdown={preamble}
            showFrontmatter={false}
            onNavigate={onNavigate}
            docRepo={docRepo}
            docPath={docPath}
          />
        </div>
      )}

      {/* Collapsible Sections */}
      <div className="space-y-3">
        {visibleSections.map((sec) => {
          const isOpen = Boolean(openSectionIds[sec.id]) || Boolean(normalizedDocQuery);
          return (
            <section key={sec.id} id={sec.id} className="muse-card scroll-mt-20">
              <button
                type="button"
                onClick={() => toggleSection(sec.id)}
                aria-expanded={isOpen}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left"
              >
                <span className="break-words text-base font-bold text-[#1a1a2e]">
                  {sec.heading}
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm text-[#555]">
                  {sec.isSection15Index && sec.tableRows ? `${sec.tableRows.length} rows` : ''}
                  {isOpen ? (
                    <ChevronDown className="h-5 w-5 text-[#1a1a2e]" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-[#1a1a2e]" />
                  )}
                </span>
              </button>

              {isOpen && (
                <div className="mt-3 border-t border-[#ddd] pt-3">
                  {sec.isSection15Index && sec.tableHeaders && sec.tableRows ? (
                    <PaginatedIndexTable
                      headers={sec.tableHeaders}
                      rows={sec.tableRows}
                      proseBefore={sec.proseBeforeTable}
                      proseAfter={sec.proseAfterTable}
                      query={effectiveIndexQuery}
                      onQueryChange={(q) => {
                        setIndexFilterTouched(true);
                        setIndexQuery(q);
                        setIndexPage(1);
                      }}
                      page={indexPage}
                      onPageChange={setIndexPage}
                      onNavigate={onNavigate}
                      docRepo={docRepo}
                      docPath={docPath}
                    />
                  ) : (
                    <MarkdownRenderer
                      markdown={sec.body}
                      showFrontmatter={false}
                      onNavigate={onNavigate}
                      docRepo={docRepo}
                      docPath={docPath}
                    />
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

interface PaginatedIndexTableProps {
  headers: string[];
  rows: string[][];
  proseBefore?: string;
  proseAfter?: string;
  query: string;
  onQueryChange: (q: string) => void;
  page: number;
  onPageChange: (p: number) => void;
  onNavigate?: (path: string) => void;
  docRepo?: 'app' | 'library';
  docPath?: string;
}

const PaginatedIndexTable: React.FC<PaginatedIndexTableProps> = ({
  headers,
  rows,
  proseBefore,
  proseAfter,
  query,
  onQueryChange,
  page,
  onPageChange,
  onNavigate,
  docRepo,
  docPath,
}) => {
  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalized) return rows;
    return rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(normalized)));
  }, [rows, normalized]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * ROWS_PER_PAGE;
  const pageRows = filtered.slice(start, start + ROWS_PER_PAGE);

  return (
    <div className="space-y-3">
      {proseBefore && (
        <MarkdownRenderer
          markdown={proseBefore}
          showFrontmatter={false}
          onNavigate={onNavigate}
          docRepo={docRepo}
          docPath={docPath}
        />
      )}

      <div className="rounded-[6px] border border-[#ccc] bg-[#fdfdf8] p-3">
        <label htmlFor="sec15-filter" className="mb-1.5 block text-sm font-bold text-[#1a1a2e]">
          Search §15 Source Index ({rows.length} entries)
        </label>
        <input
          id="sec15-filter"
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Filter by source ID, title, date, or topic…"
          className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 py-2 text-base text-[#1a1a1a]"
        />
        <p className="m-0 mt-2 text-sm text-[#555]">
          Showing {filtered.length === 0 ? 0 : start + 1}–{Math.min(start + ROWS_PER_PAGE, filtered.length)} of{' '}
          {filtered.length} matching row(s) (page {safePage} of {totalPages}).
        </p>
      </div>

      {/* Paginated stacked cards on mobile */}
      <div className="space-y-2.5">
        {pageRows.map((row, idx) => (
          <div key={`idx-row-${start + idx}`} className="muse-card bg-[#fdfdf8] space-y-1.5">
            {row.map((cell, cIdx) => (
              <div
                key={`idx-cell-${start + idx}-${cIdx}`}
                className="border-b border-[#eee] pb-1 last:border-b-0 last:pb-0"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">
                  {headers[cIdx] || `Field ${cIdx + 1}`}
                </div>
                <div className="mt-0.5 break-words text-sm text-[#1a1a1a]">{cell}</div>
              </div>
            ))}
          </div>
        ))}
        {pageRows.length === 0 && (
          <p className="text-sm text-[#555]">No source index rows match &ldquo;{query}&rdquo;.</p>
        )}
      </div>

      {/* Pagination Controls (44px+ tap targets) */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 pt-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            className="min-h-[44px] min-w-[100px] rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#fdfdf8] disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm font-semibold text-[#1a1a2e]">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            className="min-h-[44px] min-w-[100px] rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#fdfdf8] disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {proseAfter && (
        <MarkdownRenderer
          markdown={proseAfter}
          showFrontmatter={false}
          onNavigate={onNavigate}
          docRepo={docRepo}
          docPath={docPath}
        />
      )}
    </div>
  );
};
