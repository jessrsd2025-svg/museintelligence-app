import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  FileText,
  HardDrive,
  Search,
  Send,
  Star,
  WifiOff,
} from 'lucide-react';
import { APP_REPO, COMBINED_MARKDOWN_COUNT, LIBRARY_REPO } from '../data/appData';
import {
  APP_REPO_DOCS,
  buildPinnedGitHubViewUrl,
  formatBytes,
  LIBRARY_NON_POST_DOCS,
  LibraryDocEntry,
  loadLibraryBlogPosts,
} from '../data/libraryCatalog';
import {
  CachedDocMeta,
  fetchDocumentWithCacheOnOpen,
  getCachedDocsIndex,
} from '../utils/docCache';
import {
  formatStagedBytes,
  getStagedFiles,
  STAGED_LOCAL_LABEL,
  StagedFileRecord,
} from '../utils/stagedFiles';
import {
  CANONICAL_PROVENANCE_LABEL,
  retrieveCombinedContext,
} from '../utils/promptRetrieval';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import { AgentsConstitutionViewer } from '../components/AgentsConstitutionViewer';

interface LibraryPageProps {
  selectedDocId: string | null;
  onNavigate: (path: string) => void;
  isOnline: boolean;
}

const APP_GROUP_ORDER = [
  'Specs & renderings',
  'Papers',
  'Docs',
  'Governance',
  'Skills',
  'Wiki & roadmap',
  'Archive',
] as const;

const SEARCH_PAGE_SIZE = 30;

export const LibraryPage: React.FC<LibraryPageProps> = ({
  selectedDocId,
  onNavigate,
  isOnline,
}) => {
  const [blogPosts, setBlogPosts] = useState<LibraryDocEntry[]>([]);
  const [indexLoading, setIndexLoading] = useState(true);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [cachedDocs, setCachedDocs] = useState<Record<string, CachedDocMeta>>(() =>
    getCachedDocsIndex()
  );

  // Browse & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [repoFilter, setRepoFilter] = useState<'all' | 'app' | 'library' | 'cached' | 'staged'>('all');
  const [stagedFiles, setStagedFiles] = useState<ReadonlyArray<Readonly<StagedFileRecord>>>([]);
  const [openYears, setOpenYears] = useState<Record<string, boolean>>({ '2026': true });
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({ '2026-11': true });

  useEffect(() => {
    let active = true;
    loadLibraryBlogPosts()
      .then((posts) => {
        if (active) {
          setBlogPosts(posts);
          setIndexLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setIndexError(err instanceof Error ? err.message : String(err));
          setIndexLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Refresh local cached docs list and read-only IndexedDB staged files when returning to browse view
  useEffect(() => {
    if (!selectedDocId) {
      setCachedDocs(getCachedDocsIndex());
      let active = true;
      getStagedFiles()
        .then((rows) => {
          if (active) setStagedFiles(rows);
        })
        .catch(() => {
          if (active) setStagedFiles([]);
        });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [selectedDocId]);

  const allDocuments = useMemo(
    () => [...APP_REPO_DOCS, ...LIBRARY_NON_POST_DOCS, ...blogPosts],
    [blogPosts]
  );

  const selectedDoc = useMemo(() => {
    if (!selectedDocId) return null;
    return allDocuments.find((d) => d.id === selectedDocId) || null;
  }, [allDocuments, selectedDocId]);

  // Group blog posts by Year -> Year-Month
  const postsByYearMonth = useMemo(() => {
    const map = new Map<string, Map<string, LibraryDocEntry[]>>();
    for (const post of blogPosts) {
      const yr = post.year || 'Unknown';
      const ym = post.yearMonth || 'Unknown';
      if (!map.has(yr)) map.set(yr, new Map());
      const ymMap = map.get(yr)!;
      if (!ymMap.has(ym)) ymMap.set(ym, []);
      ymMap.get(ym)!.push(post);
    }
    const years = Array.from(map.keys()).sort((a, b) => b.localeCompare(a));
    return years.map((year) => {
      const ymMap = map.get(year)!;
      const months = Array.from(ymMap.keys())
        .sort((a, b) => b.localeCompare(a))
        .map((ym) => ({
          yearMonth: ym,
          posts: ymMap.get(ym)!,
        }));
      const total = months.reduce((sum, m) => sum + m.posts.length, 0);
      return { year, total, months };
    });
  }, [blogPosts]);

  const handleDocCached = useCallback(() => {
    setCachedDocs(getCachedDocsIndex());
  }, []);

  // Filter / Search results across ALL 605 canonical documents + separated read-only staged retrieval
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = normalizedQuery.length > 0 || repoFilter === 'cached' || repoFilter === 'staged';

  const filteredDocs = useMemo(() => {
    if (repoFilter === 'staged') return [];
    let base = allDocuments;
    if (repoFilter === 'app') base = APP_REPO_DOCS;
    else if (repoFilter === 'library') base = [...LIBRARY_NON_POST_DOCS, ...blogPosts];
    else if (repoFilter === 'cached') base = allDocuments.filter((d) => Boolean(cachedDocs[d.id]));

    if (!normalizedQuery) return base;
    return base.filter(
      (d) =>
        d.title.toLowerCase().includes(normalizedQuery) ||
        d.path.toLowerCase().includes(normalizedQuery) ||
        (d.sourceId && d.sourceId.toLowerCase().includes(normalizedQuery)) ||
        (d.date && d.date.toLowerCase().includes(normalizedQuery)) ||
        d.group.toLowerCase().includes(normalizedQuery)
    );
  }, [allDocuments, blogPosts, cachedDocs, normalizedQuery, repoFilter]);

  const stagedSearchHits = useMemo(() => {
    if (stagedFiles.length === 0) return [];
    if (repoFilter === 'staged' && !normalizedQuery) {
      return retrieveCombinedContext({
        query: '',
        canonicalDocs: [],
        stagedFiles,
        selectedStagedIds: new Set(stagedFiles.map((f) => f.id)),
        maxCanonical: 0,
        maxStaged: Math.min(stagedFiles.length, 8),
      }).staged_hits;
    }
    if (!normalizedQuery) return [];
    return retrieveCombinedContext({
      query: searchQuery,
      canonicalDocs: [],
      stagedFiles,
      maxCanonical: 0,
      maxStaged: 8,
    }).staged_hits;
  }, [normalizedQuery, repoFilter, searchQuery, stagedFiles]);

  // If a specific document is open, render the Document Reader View
  if (selectedDocId) {
    if (indexLoading && !selectedDoc) {
      return (
        <div className="muse-card">
          <p className="m-0 text-base">Loading Library index…</p>
        </div>
      );
    }
    if (!selectedDoc) {
      return (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => onNavigate('/library')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 text-sm font-semibold text-[#9ecbff]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Library
          </button>
          <div className="muse-card">
            <p className="m-0 font-bold text-[#b00020]">Document not found in Library catalog.</p>
            <p className="m-0 mt-1 break-all text-sm text-[#444]">Requested ID: {selectedDocId}</p>
          </div>
        </div>
      );
    }

    return (
      <DocumentReaderView
        key={selectedDoc.id}
        doc={selectedDoc}
        isOnline={isOnline}
        onBack={() => onNavigate('/library')}
        onCached={handleDocCached}
        onNavigate={onNavigate}
      />
    );
  }

  const totalSearchPages = Math.max(1, Math.ceil(filteredDocs.length / SEARCH_PAGE_SIZE));
  const safeSearchPage = Math.min(searchPage, totalSearchPages);
  const pagedResults = filteredDocs.slice(
    (safeSearchPage - 1) * SEARCH_PAGE_SIZE,
    safeSearchPage * SEARCH_PAGE_SIZE
  );

  const openDoc = (doc: LibraryDocEntry) => {
    onNavigate(`/library/doc?id=${encodeURIComponent(doc.id)}`);
  };

  const startHereDocs = APP_REPO_DOCS.filter((d) => d.pinnedStartHere);
  const cachedCount = Object.keys(cachedDocs).length;
  const loadedCount = APP_REPO_DOCS.length + LIBRARY_NON_POST_DOCS.length + blogPosts.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="muse-h1 m-0">Library</h1>
        <span className="rounded border border-[#1a1a2e] bg-[#eef2f8] px-2 py-0.5 text-xs font-bold text-[#1a1a2e]">
          {indexLoading ? COMBINED_MARKDOWN_COUNT : loadedCount} documents
        </span>
      </div>

      {/* Counts summary matching inventory verbatim (§2.10, §4.5) */}
      <section className="muse-card space-y-2">
        <p className="m-0 text-base">
          Every markdown document from both repositories:{' '}
          <strong>app repo ({APP_REPO.markdownCount})</strong> +{' '}
          <strong>library repo ({LIBRARY_REPO.markdownCount})</strong> ={' '}
          <strong>{COMBINED_MARKDOWN_COUNT} files</strong> (27,835,206 bytes total).
        </p>
        <p className="m-0 text-xs text-[#555]">
          App @ <code className="muse-code-inline">{APP_REPO.shortSha}</code> · Library @{' '}
          <code className="muse-code-inline">{LIBRARY_REPO.shortSha}</code> (580 posts + 4
          non-post docs). Library index ships offline with the app shell; individual documents fetch
          on demand and cache on open. Snapshot is 4 published blog posts behind the live blog
          (deferred).
        </p>
      </section>

      {/* Search Box across all 605 documents */}
      <section className="muse-card space-y-2.5">
        <label htmlFor="library-search" className="block text-sm font-bold text-[#1a1a2e]">
          Search all {COMBINED_MARKDOWN_COUNT} documents (title, path, source ID, date)
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#555]"
            aria-hidden="true"
          />
          <input
            id="library-search"
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchPage(1);
            }}
            placeholder='Try "MuseIntelligence ICD203", "AEQUITAS", "DeFi", or "Chainlink"…'
            className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white py-2 pr-3 pl-9 text-base text-[#1a1a1a]"
          />
        </div>

        {/* Filter pills (44px+ tap targets, 8px spacing) */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter library scope">
          {(
            [
              { key: 'all', label: `All (${COMBINED_MARKDOWN_COUNT})` },
              { key: 'app', label: `App repo (${APP_REPO.markdownCount})` },
              { key: 'library', label: `Library repo (${LIBRARY_REPO.markdownCount})` },
              { key: 'cached', label: `Cached offline (${cachedCount})` },
              { key: 'staged', label: `Staged local (${stagedFiles.length})` },
            ] as const
          ).map((f) => {
            const active = repoFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setRepoFilter(f.key);
                  setSearchPage(1);
                }}
                aria-pressed={active}
                className={`min-h-[44px] rounded-[6px] border px-3 text-sm font-semibold ${
                  active
                    ? 'border-[#1a1a2e] bg-[#1a1a2e] text-[#9ecbff]'
                    : 'border-[#ccc] bg-[#fdfdf8] text-[#1a1a1a]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {(normalizedQuery.length > 0 || stagedFiles.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e5dd] pt-2.5 text-xs text-[#444]">
            <span>
              Corpus search integrates read-only staged retrieval ({stagedFiles.length} local file
              {stagedFiles.length === 1 ? '' : 's'}) with strict provenance separation.
            </span>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  normalizedQuery
                    ? `/prompt?q=${encodeURIComponent(searchQuery.trim())}`
                    : '/prompt'
                )
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {normalizedQuery ? 'Open query in Prompt Window' : 'Open Prompt Window'}
            </button>
          </div>
        )}
      </section>

      {indexError && (
        <div className="muse-card border-[#b00020] bg-[#fdecec] text-sm text-[#7a0016]">
          Failed to load library-index.json: {indexError}
        </div>
      )}

      {/* Search / Cached / Staged Results Mode */}
      {isFiltering ? (
        <section className="space-y-4">
          {repoFilter !== 'staged' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="muse-h2 m-0">
                    {repoFilter === 'cached' && !normalizedQuery
                      ? `Cached Offline Documents (${filteredDocs.length})`
                      : `Canonical Corpus Matches (${filteredDocs.length})`}
                  </h2>
                  <span className="rounded border border-[#1a1a2e] bg-[#eef2f8] px-2 py-0.5 text-[11px] font-bold text-[#1a1a2e]">
                    {CANONICAL_PROVENANCE_LABEL}
                  </span>
                </div>
                {normalizedQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[44px] rounded-[6px] border border-[#ccc] bg-white px-3 text-sm font-semibold text-[#0f4c81]"
                  >
                    Clear search
                  </button>
                )}
              </div>

              {pagedResults.length === 0 ? (
                <div className="muse-card text-sm text-[#555]">
                  {repoFilter === 'cached' && !normalizedQuery
                    ? 'No documents cached offline yet. Open any document while online to cache it automatically for offline reading.'
                    : `No canonical documents match "${searchQuery}".`}
                </div>
              ) : (
                <div className="space-y-2">
                  {pagedResults.map((doc) => (
                    <DocListRow
                      key={doc.id}
                      doc={doc}
                      cachedMeta={cachedDocs[doc.id]}
                      onOpen={openDoc}
                    />
                  ))}
                </div>
              )}

              {totalSearchPages > 1 && (
                <div className="flex items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    disabled={safeSearchPage <= 1}
                    onClick={() => setSearchPage((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] min-w-[100px] rounded-[6px] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#fdfdf8] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-sm font-semibold">
                    Page {safeSearchPage} / {totalSearchPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeSearchPage >= totalSearchPages}
                    onClick={() => setSearchPage((p) => Math.min(totalSearchPages, p + 1))}
                    className="min-h-[44px] min-w-[100px] rounded-[6px] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#fdfdf8] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Strictly Separated Local Staged Bucket (STAGED_LOCAL / NON_CANONICAL) */}
          {(repoFilter === 'staged' || stagedSearchHits.length > 0) && (
            <section
              aria-labelledby="staged-search-heading"
              className="muse-card space-y-2.5 border-[#8a6d00] bg-[#fffdf2]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Database className="h-4 w-4 text-[#5c4800]" aria-hidden="true" />
                  <h2 id="staged-search-heading" className="muse-h2 m-0 text-[#5c4800]">
                    Staged Local Matches ({stagedSearchHits.length})
                  </h2>
                  <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-[11px] font-bold text-[#5c4800]">
                    {STAGED_LOCAL_LABEL}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('/documents')}
                  className="min-h-[44px] rounded-[6px] border border-[#8a6d00] bg-white px-3 text-xs font-semibold text-[#5c4800]"
                >
                  Manage in Documents
                </button>
              </div>

              {stagedSearchHits.length === 0 ? (
                <p className="m-0 text-sm text-[#555]">
                  {stagedFiles.length === 0
                    ? 'No local files staged in IndexedDB yet. Add UTF-8 files in Documents → Add Files (Local Staging).'
                    : `No staged local files match "${searchQuery}".`}
                </p>
              ) : (
                <div className="space-y-2">
                  {stagedSearchHits.map((hit) => (
                    <article
                      key={hit.id}
                      className="rounded-[6px] border border-[#8a6d00]/40 bg-white p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-1.5 py-0.5 text-[11px] font-bold text-[#5c4800]">
                            {hit.provenance_label}
                          </span>
                          <span className="rounded border border-[#555] bg-[#f4f4ee] px-1.5 py-0.5 text-[11px] font-semibold text-[#333]">
                            {hit.epistemic_tag}
                          </span>
                          <span className="break-all text-sm font-bold text-[#1a1a2e]">
                            {hit.filename}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate(
                              `/prompt?q=${encodeURIComponent(searchQuery.trim() || hit.filename)}`
                            )
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3 text-xs font-semibold text-[#9ecbff]"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                          Analyze in Prompt Window
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#555]">
                        <span>{hit.source_id}</span>
                        <span>sha256={hit.sha256.slice(0, 16)}…</span>
                        <span>stagedAt={hit.stagedAt}</span>
                        <span>{formatStagedBytes(hit.bytes)}</span>
                      </div>
                      <p className="m-0 line-clamp-3 break-words text-xs text-[#333]">
                        {hit.excerpt}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </section>
      ) : (
        <div className="space-y-5">
          {/* PINNED "Start here" SECTION — README.md then AGENTS.md (§2.10, §4.5) */}
          {(repoFilter === 'all' || repoFilter === 'app') && (
            <section
              aria-labelledby="start-here-heading"
              className="muse-card border-2 border-[#1a1a2e] bg-[#f4f7fc] space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <Star className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
                <h2 id="start-here-heading" className="muse-h2 m-0">
                  Start here (pinned)
                </h2>
              </div>
              <p className="m-0 text-sm text-[#333]">
                The two highest-priority documents in the MuseIntelligence workspace (app repo
                root):
              </p>
              <div className="space-y-2">
                {startHereDocs.map((doc, idx) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => openDoc(doc)}
                    className="flex min-h-[56px] w-full items-start justify-between gap-2 rounded-[6px] border border-[#1a1a2e]/40 bg-white p-3 text-left hover:bg-[#fafbff]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#1a1a2e] px-1.5 py-0.5 text-xs font-bold text-[#9ecbff]">
                          #{idx + 1}
                        </span>
                        <span className="break-words font-bold text-[#0f4c81]">{doc.title}</span>
                      </div>
                      {doc.summary && <p className="m-0 mt-1 text-sm text-[#333]">{doc.summary}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#555]">
                        <span>{doc.repoFullName}</span>
                        <span>·</span>
                        <span>{formatBytes(doc.bytes)}</span>
                        {doc.lines && (
                          <>
                            <span>·</span>
                            <span>{doc.lines} lines</span>
                          </>
                        )}
                        {cachedDocs[doc.id] && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0a6e0a]">
                            <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                            Cached offline
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* APP REPO GROUP (remaining 19 documents, grouped per §2.10) */}
          {(repoFilter === 'all' || repoFilter === 'app') && (
            <section className="space-y-3" aria-labelledby="app-repo-heading">
              <h2 id="app-repo-heading" className="muse-h2 border-b border-[#ccc] pb-1">
                App repo — museintelligence-app ({APP_REPO.markdownCount} files @ {APP_REPO.shortSha})
              </h2>

              {APP_GROUP_ORDER.map((groupName) => {
                const items = APP_REPO_DOCS.filter((d) => d.group === groupName);
                if (items.length === 0) return null;
                return (
                  <div key={groupName} className="space-y-2">
                    <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-[#555]">
                      {groupName} ({items.length})
                    </h3>
                    <div className="space-y-2">
                      {items.map((doc) => (
                        <DocListRow
                          key={doc.id}
                          doc={doc}
                          cachedMeta={cachedDocs[doc.id]}
                          onOpen={openDoc}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* LIBRARY REPO GROUP (4 non-post docs + 580 blog posts by Year / Month) */}
          {(repoFilter === 'all' || repoFilter === 'library') && (
            <section className="space-y-3" aria-labelledby="library-repo-heading">
              <h2 id="library-repo-heading" className="muse-h2 border-b border-[#ccc] pb-1">
                Library repo — museintelligence-library ({LIBRARY_REPO.markdownCount} files @{' '}
                {LIBRARY_REPO.shortSha})
              </h2>

              {/* 4 Non-Post Docs */}
              <div className="space-y-2">
                <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-[#555]">
                  Library Governance &amp; Docs ({LIBRARY_NON_POST_DOCS.length})
                </h3>
                <div className="space-y-2">
                  {LIBRARY_NON_POST_DOCS.map((doc) => (
                    <DocListRow
                      key={doc.id}
                      doc={doc}
                      cachedMeta={cachedDocs[doc.id]}
                      onOpen={openDoc}
                    />
                  ))}
                </div>
              </div>

              {/* 580 Blog Posts by Year -> Month */}
              <div className="space-y-2.5 pt-1">
                <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-[#555]">
                  Blog Posts by Year &amp; Month ({blogPosts.length || LIBRARY_REPO.postCount})
                </h3>

                {indexLoading ? (
                  <div className="muse-card text-sm text-[#555]">Loading 580 blog posts index…</div>
                ) : (
                  <div className="space-y-2.5">
                    {postsByYearMonth.map(({ year, total, months }) => {
                      const yearOpen = Boolean(openYears[year]);
                      return (
                        <div key={year} className="muse-card">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenYears((prev) => ({ ...prev, [year]: !prev[year] }))
                            }
                            aria-expanded={yearOpen}
                            className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left font-bold text-[#1a1a2e]"
                          >
                            <span className="text-base">
                              {year} ({total} {total === 1 ? 'post' : 'posts'})
                            </span>
                            {yearOpen ? (
                              <ChevronDown className="h-5 w-5" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-5 w-5" aria-hidden="true" />
                            )}
                          </button>

                          {yearOpen && (
                            <div className="mt-2.5 space-y-2 border-t border-[#ddd] pt-2.5">
                              {months.map(({ yearMonth, posts }) => {
                                const monthOpen = Boolean(openMonths[yearMonth]);
                                return (
                                  <div
                                    key={yearMonth}
                                    className="rounded-[6px] border border-[#ddd] bg-[#fdfdf8] p-2.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setOpenMonths((prev) => ({
                                          ...prev,
                                          [yearMonth]: !prev[yearMonth],
                                        }))
                                      }
                                      aria-expanded={monthOpen}
                                      className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-sm font-bold text-[#1a1a2e]"
                                    >
                                      <span>
                                        {yearMonth} ({posts.length}{' '}
                                        {posts.length === 1 ? 'post' : 'posts'})
                                      </span>
                                      {monthOpen ? (
                                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                      )}
                                    </button>

                                    {monthOpen && (
                                      <div className="mt-2 space-y-2 border-t border-[#e5e5dd] pt-2">
                                        {posts.map((post) => (
                                          <DocListRow
                                            key={post.id}
                                            doc={post}
                                            cachedMeta={cachedDocs[post.id]}
                                            onOpen={openDoc}
                                          />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

interface DocListRowProps {
  doc: LibraryDocEntry;
  cachedMeta?: CachedDocMeta;
  onOpen: (doc: LibraryDocEntry) => void;
}

const DocListRow: React.FC<DocListRowProps> = ({ doc, cachedMeta, onOpen }) => {
  return (
    <button
      type="button"
      onClick={() => onOpen(doc)}
      className="flex min-h-[52px] w-full items-start justify-between gap-2 rounded-[6px] border border-[#ccc] bg-white p-3 text-left hover:bg-[#f8f9fc]"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <FileText className="h-4 w-4 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
          <span className="break-words text-sm font-bold text-[#0f4c81]">{doc.title}</span>
          {doc.isLiveDefiSkill && (
            <span className="rounded border border-[#0a6e0a] bg-[#eaf7ea] px-1.5 py-0.5 text-[11px] font-bold text-[#0a6e0a]">
              LIVE §9.8
            </span>
          )}
          {doc.isArchiveOnly && (
            <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-1.5 py-0.5 text-[11px] font-bold text-[#8a6d00]">
              ARCHIVE ONLY
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#555]">
          {doc.date && <span className="font-semibold text-[#333]">{doc.date}</span>}
          {doc.sourceId && <code className="muse-code-inline">{doc.sourceId}</code>}
          <span className="break-all font-mono">{doc.path}</span>
          {doc.bytes !== undefined && <span>· {formatBytes(doc.bytes)}</span>}
          {cachedMeta && (
            <span className="inline-flex items-center gap-1 font-semibold text-[#0a6e0a]">
              <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
              Cached
            </span>
          )}
        </div>
      </div>
      <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-[#555]" aria-hidden="true" />
    </button>
  );
};

interface DocumentReaderViewProps {
  doc: LibraryDocEntry;
  isOnline: boolean;
  onBack: () => void;
  onCached: () => void;
  onNavigate: (path: string) => void;
}

const DocumentReaderView: React.FC<DocumentReaderViewProps> = ({
  doc,
  isOnline,
  onBack,
  onCached,
  onNavigate,
}) => {
  const [content, setContent] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!doc.isArchiveOnly);
  const [error, setError] = useState<string | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [loadedBytes, setLoadedBytes] = useState<number | undefined>(doc.bytes);

  useEffect(() => {
    if (doc.isArchiveOnly) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setContent(null);

    fetchDocumentWithCacheOnOpen(doc)
      .then((res) => {
        if (!active) return;
        setContent(res.content);
        setFromCache(res.fromCache);
        setCachedAt(res.cachedAt);
        setLoadedBytes(res.bytes);
        setLoading(false);
        onCached();
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [doc, onCached]);

  const sourceUrl = buildPinnedGitHubViewUrl(doc);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] bg-[#1a1a2e] px-3.5 text-sm font-semibold text-[#9ecbff]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          Back to Library
        </button>

        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#ccc] bg-white px-3 text-sm font-semibold text-[#0f4c81] no-underline"
        >
          <span>View source</span>
          <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
      </div>

      {/* Offline / Cached Copy Banner (§3.2) */}
      {(fromCache || !isOnline) && cachedAt && (
        <div
          role="status"
          className="muse-card border-[#8a6d00] bg-[#fff8dc] text-sm font-semibold text-[#5c4800]"
        >
          <div className="flex items-start gap-2">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#8a6d00]" aria-hidden="true" />
            <span>
              Last updated: {cachedAt} — showing cached copy (cache-on-open offline storage).
            </span>
          </div>
        </div>
      )}

      {/* Mandatory Source / Provenance Header on EVERY document (§2.10, §4.5, §6) */}
      <section className="muse-card space-y-2 bg-[#f8f9fc] border-[#1a1a2e]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-xs font-bold text-[#8a6d00]">
            SOURCE_REPORTED
          </span>
          {doc.isLiveDefiSkill && (
            <span className="rounded border border-[#0a6e0a] bg-[#eaf7ea] px-2 py-0.5 text-xs font-bold text-[#0a6e0a]">
              §9.8 LIVE @ {doc.shortSha}
            </span>
          )}
          {cachedAt && isOnline && !fromCache && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0a6e0a]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Cached for offline reading ({cachedAt.slice(0, 19).replace('T', ' ')} UTC)
            </span>
          )}
        </div>

        <h1 className="muse-h1 m-0 break-words">{doc.title}</h1>

        <dl className="m-0 space-y-1 text-xs text-[#333]">
          <div className="break-all">
            <strong className="text-[#1a1a2e]">Repo:</strong>{' '}
            <code className="muse-code-inline">{doc.repoFullName}</code>
          </div>
          <div className="break-all">
            <strong className="text-[#1a1a2e]">Path:</strong>{' '}
            <code className="muse-code-inline">{doc.path}</code>
          </div>
          <div className="break-all">
            <strong className="text-[#1a1a2e]">Pinned commit:</strong>{' '}
            <code className="muse-code-inline">{doc.commitSha}</code>
          </div>
          {doc.sourceId && (
            <div className="break-all">
              <strong className="text-[#1a1a2e]">Source ID:</strong>{' '}
              <code className="muse-code-inline">{doc.sourceId}</code>
              {doc.date ? ` · Date: ${doc.date}` : ''}
            </div>
          )}
          {loadedBytes !== undefined && (
            <div>
              <strong className="text-[#1a1a2e]">Size:</strong> {formatBytes(loadedBytes)} (
              {loadedBytes.toLocaleString()} bytes)
            </div>
          )}
        </dl>

        {doc.isLiveDefiSkill && (
          <p className="m-0 rounded border border-[#0a6e0a]/30 bg-[#eaf7ea] p-2 text-xs text-[#0a4f0a]">
            <strong>Live §9.8 Chainlink + DTCC:</strong> This document is fetched live from commit{' '}
            <code className="muse-code-inline">15483396</code> (25,172 bytes, SHA{' '}
            <code className="muse-code-inline">b4be4806…</code>). Nothing here is VERIFIED_FACT
            until Human Supervisor sign-off at Gate E3.
          </p>
        )}
      </section>

      {/* Special guard for 13.69 MB verbatim blog archive (§2.10, §4.5) */}
      {doc.isArchiveOnly ? (
        <section className="muse-card space-y-3">
          <h2 className="muse-h2 m-0">Verbatim Blog Archive (Not Rendered as One Page)</h2>
          <p className="m-0 text-base">
            <code className="muse-code-inline">docs/wordpress-posts.md</code> is the 13,689,381-byte
            verbatim archive of all 580 WordPress posts. Per the mobile PWA specification (§2.10,
            §4.5), it is listed for complete inventory accounting (21 app-repo markdowns) and is
            intentionally not rendered as a single giant page on mobile.
          </p>
          <p className="m-0 text-base">
            The readable units are the <strong>580 individual post files</strong> in the Library
            repo, grouped by year and month and searchable from the Library index.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[6px] bg-[#1a1a2e] px-4 text-base font-semibold text-[#9ecbff] sm:w-auto"
          >
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            Browse the 580 individual posts in the Library
          </button>
        </section>
      ) : loading ? (
        <div className="muse-card text-base text-[#444]">
          Fetching <code className="muse-code-inline">{doc.path}</code> at pinned SHA{' '}
          <code className="muse-code-inline">{doc.shortSha}</code>…
        </div>
      ) : error ? (
        <div className="muse-card border-[#b00020] bg-[#fdecec] space-y-2 text-[#7a0016]">
          <p className="m-0 font-bold">Could not load document</p>
          <p className="m-0 text-sm">{error}</p>
          {!isOnline && (
            <p className="m-0 text-sm">
              You are currently offline and this document has not been opened before. Open it once
              while online to cache it on your device.
            </p>
          )}
        </div>
      ) : content !== null ? (
        doc.isAgentsConstitution ? (
          <AgentsConstitutionViewer
            markdown={content}
            onNavigate={onNavigate}
            docRepo={doc.repo}
            docPath={doc.path}
          />
        ) : (
          <article className="muse-card">
            <MarkdownRenderer
              markdown={content}
              showFrontmatter={true}
              onNavigate={onNavigate}
              docRepo={doc.repo}
              docPath={doc.path}
            />
          </article>
        )
      ) : null}
    </div>
  );
};
