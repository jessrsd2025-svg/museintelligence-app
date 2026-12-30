import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  HardDrive,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  COMBINED_MARKDOWN_COUNT,
  QuarantinedClaim,
  REGISTERED_SOURCES,
  STORED_FILES,
} from '../data/appData';
import { MarkdownRenderer } from '../components/MarkdownRenderer';
import {
  clearStagedFiles,
  formatStagedBytes,
  formatStagedPreviewMarkdown,
  listStagedFiles,
  MAX_STAGED_FILE_BYTES,
  MAX_STAGED_FILES,
  MAX_STAGED_TOTAL_BYTES,
  readBrowserFileToRawInput,
  removeStagedFile,
  STAGED_LOCAL_LABEL,
  StagedFileRecord,
  StagedFileRejection,
  stageFilesBatch,
} from '../utils/stagedFiles';

interface DocumentsPageProps {
  stagingOnly?: boolean;
  onNavigate: (path: string) => void;
  onQuarantineSubmission?: (claim: QuarantinedClaim) => void;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({
  stagingOnly = false,
  onNavigate,
  onQuarantineSubmission,
}) => {
  const [expandedSha, setExpandedSha] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Local IndexedDB staged files (strictly non-canonical, zero server/repo/graph writes)
  const [stagedFiles, setStagedFiles] = useState<StagedFileRecord[]>([]);
  const [stagedLoading, setStagedLoading] = useState(true);
  const [stagedError, setStagedError] = useState<string | null>(null);
  const [rejections, setRejections] = useState<StagedFileRejection[]>([]);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    listStagedFiles()
      .then((items) => {
        if (!active) return;
        setStagedFiles(items);
        setStagedLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setStagedError(err instanceof Error ? err.message : 'IndexedDB staging store unavailable.');
        setStagedLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopySha = async (sourceId: string, sha: string) => {
    setExpandedSha((prev) => ({ ...prev, [sourceId]: true }));
    if (navigator.clipboard && sha) {
      try {
        await navigator.clipboard.writeText(sha);
        setCopiedId(sourceId);
        setTimeout(() => setCopiedId((cur) => (cur === sourceId ? null : cur)), 2000);
      } catch {
        // Ignore clipboard errors in restricted contexts
      }
    }
  };

  const handleIncomingFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setIsProcessing(true);
      setStagedError(null);
      try {
        const rawInputs = await Promise.all(files.map((f) => readBrowserFileToRawInput(f)));
        const result = await stageFilesBatch(rawInputs);
        setStagedFiles(result.allStaged);
        setRejections(result.rejected);

        if (onQuarantineSubmission) {
          for (const rej of result.rejected) {
            if (rej.quarantined) {
              onQuarantineSubmission({
                claim_id: `CLAIM-STAGED-${Date.now().toString(36).toUpperCase()}`,
                text: `Refused staged upload "${rej.sanitized_name || rej.original_name}": ${rej.message}`,
                epistemic_state: 'QUARANTINED',
                confidence: 'STAGED_UNVERIFIED',
                reason: rej.message,
                temporal_reference: rej.retrieval_timestamp.slice(0, 10),
                source_id: `STAGED-REJECTED-${rej.reason_code}`,
                source_locator: `staged://local/${rej.sanitized_name || 'refused'}`,
                retrieval_timestamp: rej.retrieval_timestamp,
                notes:
                  'Fail-closed rejection during local IndexedDB staging. File was not stored and no canonical write occurred.',
              });
            }
          }
          for (const acc of result.accepted) {
            if (acc.verified_fact_stripped) {
              onQuarantineSubmission({
                claim_id: `CLAIM-VFSTRIP-${Date.now().toString(36).toUpperCase()}`,
                text: `Caller-supplied VERIFIED_FACT stripped from staged file "${acc.filename}" (${acc.verified_fact_strip_count || 1} occurrence(s)).`,
                epistemic_state: 'QUARANTINED',
                confidence: 'STAGED_UNVERIFIED',
                reason:
                  'SILENT_EPISTEMIC_UPGRADE: caller-supplied VERIFIED_FACT stripped before hashing and local staging (Gate E3 required).',
                temporal_reference: acc.retrieval_timestamp.slice(0, 10),
                source_id: acc.source_id,
                source_locator: acc.source_locator,
                retrieval_timestamp: acc.retrieval_timestamp,
                notes:
                  'Staged locally as STAGED_UNVERIFIED with VERIFIED_FACT replaced by placeholder. Zero canonical writes.',
              });
            }
          }
        }
      } catch (err) {
        setStagedError(err instanceof Error ? err.message : 'Failed to stage selected files.');
      } finally {
        setIsProcessing(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [onQuarantineSubmission]
  );

  const handleRemoveStaged = async (id: string) => {
    setStagedError(null);
    try {
      await removeStagedFile(id);
      setStagedFiles((prev) => prev.filter((item) => item.id !== id));
      setPreviewId((cur) => (cur === id ? null : cur));
    } catch (err) {
      setStagedError(err instanceof Error ? err.message : 'Failed to remove staged file.');
    }
  };

  const handleClearStaged = async () => {
    setStagedError(null);
    try {
      await clearStagedFiles();
      setStagedFiles([]);
      setRejections([]);
      setPreviewId(null);
    } catch (err) {
      setStagedError(err instanceof Error ? err.message : 'Failed to clear staged files.');
    }
  };

  const totalStagedBytes = stagedFiles.reduce((sum, item) => sum + item.bytes, 0);

  const stagingPanel = (
      <section
        aria-labelledby="add-files-staging-heading"
        className="muse-card space-y-3 border-2 border-[#1a1a2e] bg-[#f8f9fc]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FilePlus2 className="h-5 w-5 shrink-0 text-[#1a1a2e]" aria-hidden="true" />
            <h2 id="add-files-staging-heading" className="muse-h2 m-0">
              Add Files (Local Staging)
            </h2>
          </div>
          <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-2 py-0.5 text-xs font-bold text-[#5c4800]">
            {STAGED_LOCAL_LABEL}
          </span>
        </div>

        <p className="m-0 text-sm text-[#333]">
          Stage local UTF-8 text files (<code className="muse-code-inline">.md</code>,{' '}
          <code className="muse-code-inline">.txt</code>,{' '}
          <code className="muse-code-inline">.json</code>,{' '}
          <code className="muse-code-inline">.csv</code>) in browser{' '}
          <strong>IndexedDB</strong> only. <code className="muse-code-inline">.pdf</code>, binary
          files, invalid UTF-8, and PC-001 prohibited causal predicates are refused fail-closed.
          Max {formatStagedBytes(MAX_STAGED_FILE_BYTES)}/file,{' '}
          {formatStagedBytes(MAX_STAGED_TOTAL_BYTES)} total, {MAX_STAGED_FILES} files. Zero server
          uploads or canonical writes; canonical corpus remains {COMBINED_MARKDOWN_COUNT} files and
          staged files never sync to GitHub, Firebase, or Neo4j.
        </p>

        {/* Dropzone + Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void handleIncomingFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-[6px] border-2 border-dashed p-4 text-center transition-colors ${
            isDragging
              ? 'border-[#0f4c81] bg-[#eaf2fb]'
              : 'border-[#99a3b3] bg-white'
          }`}
        >
          <input
            ref={fileInputRef}
            id="staged-file-input"
            type="file"
            multiple
            accept=".md,.txt,.json,.csv"
            disabled={isProcessing}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleIncomingFiles(e.target.files);
              }
            }}
            className="sr-only"
          />
          <div className="flex flex-col items-center gap-2">
            <Upload className="h-6 w-6 text-[#1a1a2e]" aria-hidden="true" />
            <p className="m-0 text-sm font-medium text-[#1a1a1a]">
              Drop <code className="muse-code-inline">.md</code>,{' '}
              <code className="muse-code-inline">.txt</code>,{' '}
              <code className="muse-code-inline">.json</code>, or{' '}
              <code className="muse-code-inline">.csv</code> files here, or choose files from your
              device
            </p>
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] bg-[#1a1a2e] px-4 text-sm font-semibold text-[#9ecbff] disabled:opacity-50"
            >
              <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {isProcessing ? 'Validating & Hashing…' : 'Select Files to Stage'}
            </button>
          </div>
        </div>

        {/* Quota bar + Clear Staged control */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#444]">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <HardDrive className="h-4 w-4 text-[#1a1a2e]" aria-hidden="true" />
            IndexedDB staged: {stagedFiles.length} / {MAX_STAGED_FILES} files ·{' '}
            {formatStagedBytes(totalStagedBytes)} / {formatStagedBytes(MAX_STAGED_TOTAL_BYTES)}
          </span>
          {stagedFiles.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearStaged()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[6px] border border-[#b00020] bg-white px-3 text-xs font-semibold text-[#b00020]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Staged
            </button>
          )}
        </div>

        {stagedError && (
          <div
            role="alert"
            className="rounded-[6px] border border-[#b00020] bg-[#fdecec] p-3 text-sm text-[#7a0016]"
          >
            <strong>Staging error:</strong> {stagedError}
          </div>
        )}

        {/* Fail-closed Rejection Notices */}
        {rejections.length > 0 && (
          <div
            role="alert"
            className="space-y-1.5 rounded-[6px] border border-[#b00020] bg-[#fdecec] p-3 text-sm text-[#7a0016]"
          >
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Refused Fail-Closed ({rejections.length})</span>
            </div>
            <ul className="m-0 list-disc space-y-1 pl-5 text-xs">
              {rejections.map((rej, idx) => (
                <li key={`${rej.original_name}-${idx}`} className="break-words">
                  <strong>{rej.sanitized_name || rej.original_name}</strong>{' '}
                  <code className="muse-code-inline">{rej.reason_code}</code>: {rej.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Staged Files List */}
        {stagedLoading ? (
          <p className="m-0 text-sm text-[#555]">Loading local IndexedDB staged store…</p>
        ) : stagedFiles.length === 0 ? (
          <p className="m-0 text-xs text-[#555]">
            No local files staged yet. Staged files stay in your browser&apos;s IndexedDB and are
            never written to canonical storage.
          </p>
        ) : (
          <div className="space-y-2.5">
            {stagedFiles.map((file) => {
              const isExpanded = Boolean(expandedSha[file.source_id]);
              const isCopied = copiedId === file.source_id;
              const isPreviewOpen = previewId === file.id;
              return (
                <article
                  key={file.id}
                  className="rounded-[6px] border border-[#ccc] bg-white p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-[#8a6d00] bg-[#fff8dc] px-1.5 py-0.5 text-[11px] font-bold text-[#5c4800]">
                          {file.staging_label}
                        </span>
                        <span className="rounded border border-[#555] bg-[#f4f4ee] px-1.5 py-0.5 text-[11px] font-semibold text-[#333]">
                          {file.epistemic_tag}
                        </span>
                        {file.verified_fact_stripped && (
                          <span className="rounded border border-[#b00020] bg-[#fdecec] px-1.5 py-0.5 text-[11px] font-bold text-[#7a0016]">
                            VERIFIED_FACT STRIPPED
                          </span>
                        )}
                      </div>
                      <div className="break-all text-sm font-bold text-[#1a1a2e]">
                        {file.filename}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#555]">
                        <code className="muse-code-inline">{file.source_id}</code>
                        <span className="break-all font-mono">{file.source_locator}</span>
                        <span>· {formatStagedBytes(file.bytes)}</span>
                        <span>· {file.retrieval_timestamp}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewId(isPreviewOpen ? null : file.id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border border-[#1a1a2e] bg-[#fdfdf8] px-3 text-xs font-semibold text-[#1a1a2e]"
                      >
                        {isPreviewOpen ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Preview
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemoveStaged(file.id)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-[6px] border border-[#b00020] bg-white px-3 text-xs font-semibold text-[#b00020]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>

                  {/* SHA-256 Digest Row */}
                  <div>
                    <button
                      type="button"
                      onClick={() => void handleCopySha(file.source_id, file.sha256)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[6px] border border-[#ccc] bg-[#f4f4ee] px-3 py-2 text-left"
                    >
                      <code className="break-all font-mono text-xs text-[#1a1a1a]">
                        SHA-256: {isExpanded ? file.sha256 : `${file.sha256.slice(0, 16)}…`}
                      </code>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0f4c81]">
                        {isCopied ? (
                          <>
                            <Check className="h-4 w-4 text-[#0a6e0a]" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            {isExpanded ? 'Copy' : 'Tap'}
                          </>
                        )}
                      </span>
                    </button>
                  </div>

                  {/* Escaped MarkdownRenderer Preview */}
                  {isPreviewOpen && (
                    <div className="rounded-[6px] border border-[#ddd] bg-[#fdfdf8] p-3">
                      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5c4800]">
                        {STAGED_LOCAL_LABEL} Preview (Escaped MarkdownRenderer)
                      </div>
                      <MarkdownRenderer
                        markdown={formatStagedPreviewMarkdown(file)}
                        showFrontmatter={file.extension === '.md'}
                        onNavigate={onNavigate}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
  );
  if (stagingOnly) return stagingPanel;

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">Documents</h1>

      <p className="m-0 text-base">
        Ingested sources, each registered with <code className="muse-code-inline">source_id</code>,{' '}
        <code className="muse-code-inline">source_locator</code> and{' '}
        <code className="muse-code-inline">retrieval_timestamp</code>. Ingest is done with{' '}
        <code className="muse-code-inline">museintelligence.ingest</code>;{' '}
        <code className="muse-code-inline">.pdf</code> is refused until text extraction is implemented.
      </p>

      {/* Prominent link into the full Library (§2.2) */}
      <a
        href="/library"
        onClick={(e) => {
          e.preventDefault();
          onNavigate('/library');
        }}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[6px] border border-[#1a1a2e] bg-[#1a1a2e] px-3.5 py-2.5 text-base font-semibold text-[#9ecbff] no-underline"
      >
        <span className="inline-flex items-center gap-2">
          <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
          Browse all {COMBINED_MARKDOWN_COUNT} documents in the Library
        </span>
        <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
      </a>

      {stagingPanel}

      {/* Mobile stacked cards (<640px) */}
      <div className="space-y-3 sm:hidden">
        {REGISTERED_SOURCES.map((src) => {
          const hasSha = src.sha256.length > 0;
          const isExpanded = Boolean(expandedSha[src.source_id]);
          const isCopied = copiedId === src.source_id;
          return (
            <article key={src.source_id} className="muse-card space-y-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Source ID</div>
                <div className="mt-0.5">
                  <code className="muse-code-inline font-semibold">{src.source_id}</code>
                </div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Locator</div>
                <div className="mt-0.5 break-all text-base text-[#1a1a1a]">{src.source_locator}</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Retrieved</div>
                  <div className="mt-0.5 break-words text-sm">{src.retrieval_timestamp}</div>
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#555]">Kind</div>
                  <div className="mt-0.5 text-sm font-medium">{src.kind}</div>
                </div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-[#555]">SHA-256</div>
                {hasSha ? (
                  <div className="mt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopySha(src.source_id, src.sha256)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[6px] border border-[#ccc] bg-[#f4f4ee] px-3 py-2 text-left"
                    >
                      <code className="break-all font-mono text-xs text-[#1a1a1a]">
                        {isExpanded ? src.sha256 : `${src.sha256.slice(0, 16)}…`}
                      </code>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#0f4c81]">
                        {isCopied ? (
                          <>
                            <Check className="h-4 w-4 text-[#0a6e0a]" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" aria-hidden="true" />
                            {isExpanded ? 'Copy' : 'Tap'}
                          </>
                        )}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-0.5 text-sm text-[#555]">— (not computed for conversation ref)</div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop table (>=640px) */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="muse-table">
          <thead>
            <tr>
              <th>source_id</th>
              <th>locator</th>
              <th>retrieved</th>
              <th>kind</th>
              <th>sha256</th>
            </tr>
          </thead>
          <tbody>
            {REGISTERED_SOURCES.map((src) => {
              const hasSha = src.sha256.length > 0;
              const isExpanded = Boolean(expandedSha[src.source_id]);
              const isCopied = copiedId === src.source_id;
              return (
                <tr key={src.source_id}>
                  <td>
                    <code className="muse-code-inline">{src.source_id}</code>
                  </td>
                  <td className="break-all">{src.source_locator}</td>
                  <td>{src.retrieval_timestamp}</td>
                  <td>{src.kind}</td>
                  <td>
                    {hasSha ? (
                      <button
                        type="button"
                        onClick={() => void handleCopySha(src.source_id, src.sha256)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded border border-[#ccc] bg-[#f4f4ee] px-2.5 text-left font-mono text-xs"
                        title="Click to reveal and copy full SHA-256"
                      >
                        <span className="break-all">
                          {isExpanded ? src.sha256 : `${src.sha256.slice(0, 16)}…`}
                        </span>
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-[#0a6e0a]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 shrink-0 text-[#0f4c81]" />
                        )}
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Stored files */}
      <section className="muse-card">
        <h2 className="muse-h2">Stored files</h2>
        <ul className="m-0 list-disc pl-5">
          {STORED_FILES.map((file) => (
            <li key={file}>
              <code className="muse-code-inline">{file}</code>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
