import { detectProhibitedCausalPredicate, sha256Hex } from './validators.ts';
import {
  CanonicalJsonError,
  parseStrictJsonFailClosed,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';

export const STAGED_DB_NAME = 'museintelligence-staged-v1';
export const STAGED_STORE_NAME = 'staged_files';
export const STAGED_DB_VERSION = 1;

export const ALLOWED_STAGED_EXTENSIONS = ['.md', '.txt', '.json', '.csv'] as const;
export type AllowedStagedExtension = (typeof ALLOWED_STAGED_EXTENSIONS)[number];

export const MAX_STAGED_FILE_BYTES = 1 * 1024 * 1024; // 1 MB per file
export const MAX_STAGED_TOTAL_BYTES = 5 * 1024 * 1024; // 5 MB total staged
export const MAX_STAGED_FILES = 25;

export const STAGED_LOCAL_LABEL = 'STAGED_LOCAL / NON_CANONICAL';
export const STAGED_EPISTEMIC_TAG = 'STAGED_UNVERIFIED';

export type StageRejectionCode =
  | 'REFUSED_INVALID_FILENAME'
  | 'REFUSED_UNSUPPORTED_TYPE'
  | 'REFUSED_PDF_UNSUPPORTED'
  | 'REFUSED_FILE_TOO_LARGE'
  | 'REFUSED_BINARY_CONTENT'
  | 'REFUSED_INVALID_UTF8'
  | 'REFUSED_INVALID_JSON'
  | 'REFUSED_DUPLICATE_JSON_KEY'
  | 'REFUSED_NON_FINITE_NUMBER'
  | 'REFUSED_MAX_FILES_EXCEEDED'
  | 'REFUSED_MAX_TOTAL_BYTES_EXCEEDED'
  | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
  | 'INDEXEDDB_UNAVAILABLE'
  | 'INDEXEDDB_ERROR';

export interface StagedFileRecord {
  id: string;
  source_id: string;
  source_locator: string;
  filename: string;
  extension: AllowedStagedExtension;
  bytes: number;
  sha256: string;
  retrieval_timestamp: string;
  epistemic_tag: typeof STAGED_EPISTEMIC_TAG;
  staging_label: typeof STAGED_LOCAL_LABEL;
  canonical: false;
  content: string;
  verified_fact_stripped?: boolean;
  verified_fact_strip_count?: number;
}

export interface StagedFileRejection {
  original_name: string;
  sanitized_name: string;
  reason_code: StageRejectionCode;
  message: string;
  quarantined: boolean;
  prohibited_predicates?: string[];
  retrieval_timestamp: string;
}

export interface RawFileInput {
  name: string;
  bytes: Uint8Array;
  type?: string;
}

export interface StageBatchResult {
  accepted: StagedFileRecord[];
  rejected: StagedFileRejection[];
  allStaged: StagedFileRecord[];
}

const ALLOWED_EXTENSION_SET = new Set<string>(ALLOWED_STAGED_EXTENSIONS);

/**
 * Strip path separators, traversal sequences (..), control characters, and leading dots.
 * Returns empty string if no safe filename remains.
 */
export function sanitizeStagedFilename(rawName: string): string {
  if (typeof rawName !== 'string') return '';
  // Strip control characters and null bytes first
  let cleaned = rawName.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  // Split on both POSIX and Windows path separators and keep only the terminal segment
  const segments = cleaned.split(/[\\/]+/).filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  cleaned = segments.length > 0 ? segments[segments.length - 1] : '';
  // Collapse any consecutive dot runs ("..", "...") to a single dot so no ".." traversal remains
  cleaned = cleaned.replace(/\.{2,}/g, '.');
  // Normalize internal whitespace and replace unsafe characters
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  cleaned = cleaned.replace(/[<>:"|?*]/g, '_');

  // Refuse empty, dot-only, or leading-dot hidden filenames
  if (!cleaned || cleaned === '.' || cleaned.startsWith('.')) {
    return '';
  }

  // Enforce bounded length while preserving extension
  if (cleaned.length > 120) {
    const dotIdx = cleaned.lastIndexOf('.');
    if (dotIdx > 0 && cleaned.length - dotIdx <= 10) {
      const ext = cleaned.slice(dotIdx);
      const base = cleaned.slice(0, 120 - ext.length);
      cleaned = `${base}${ext}`;
    } else {
      cleaned = cleaned.slice(0, 120);
    }
  }

  return cleaned;
}

export function getLowercaseExtension(filename: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === filename.length - 1) return '';
  return filename.slice(dotIdx).toLowerCase();
}

/**
 * Detect null bytes, well-known binary magic headers (PDF, PNG, ZIP, GZIP, JPEG, ELF, Mach-O, PE),
 * or excessive non-text control bytes.
 */
export function looksLikeBinaryContent(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return false;

  // Known binary magic prefixes
  const hasPrefix = (prefix: number[]): boolean =>
    bytes.byteLength >= prefix.length && prefix.every((b, idx) => bytes[idx] === b);

  if (
    hasPrefix([0x25, 0x50, 0x44, 0x46, 0x2d]) || // %PDF-
    hasPrefix([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) || // PNG
    hasPrefix([0x50, 0x4b, 0x03, 0x04]) || // ZIP / Office / JAR
    hasPrefix([0x1f, 0x8b]) || // GZIP
    hasPrefix([0xff, 0xd8, 0xff]) || // JPEG
    hasPrefix([0x7f, 0x45, 0x4c, 0x46]) || // ELF
    hasPrefix([0x4d, 0x5a]) || // MZ / PE
    hasPrefix([0xfe, 0xed, 0xfa, 0xce]) || // Mach-O
    hasPrefix([0xcf, 0xfa, 0xed, 0xfe]) // Mach-O 64
  ) {
    return true;
  }

  // Scan up to first 8192 bytes for NUL or disallowed ASCII control characters
  const sampleLen = Math.min(bytes.byteLength, 8192);
  let suspiciousControls = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0x00) {
      return true;
    }
    // Allow TAB (0x09), LF (0x0A), CR (0x0D), FF (0x0C)
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d && b !== 0x0c) {
      suspiciousControls++;
    }
  }

  return suspiciousControls > 0;
}

export interface ValidateFileResult {
  ok: true;
  record: StagedFileRecord;
}

export interface ValidateFileFailure {
  ok: false;
  rejection: StagedFileRejection;
}

export async function validateStagedFileInput(
  input: RawFileInput,
  nowUtc?: string
): Promise<ValidateFileResult | ValidateFileFailure> {
  const retrievalTimestamp = nowUtc || new Date().toISOString();
  const originalName = typeof input.name === 'string' ? input.name : '';
  const sanitizedName = sanitizeStagedFilename(originalName);

  if (!sanitizedName) {
    return {
      ok: false,
      rejection: {
        original_name: originalName || '(unnamed)',
        sanitized_name: '',
        reason_code: 'REFUSED_INVALID_FILENAME',
        message: 'Filename refused after path/control-character sanitization.',
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  const ext = getLowercaseExtension(sanitizedName);
  if (ext === '.pdf') {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'REFUSED_PDF_UNSUPPORTED',
        message: '.pdf is refused until text extraction is implemented. Allowed: .md, .txt, .json, .csv.',
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  if (!ALLOWED_EXTENSION_SET.has(ext)) {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'REFUSED_UNSUPPORTED_TYPE',
        message: `Unsupported file type "${ext || '(none)'}". Only .md, .txt, .json, and .csv are permitted.`,
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  const bytes = input.bytes instanceof Uint8Array ? input.bytes : new Uint8Array(0);
  if (bytes.byteLength > MAX_STAGED_FILE_BYTES) {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'REFUSED_FILE_TOO_LARGE',
        message: `File exceeds 1 MB limit (${bytes.byteLength.toLocaleString()} bytes > ${MAX_STAGED_FILE_BYTES.toLocaleString()} bytes).`,
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  if (looksLikeBinaryContent(bytes)) {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'REFUSED_BINARY_CONTENT',
        message: 'Binary content or disallowed control bytes detected. Refused fail-closed.',
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  let decodedText: string;
  try {
    decodedText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'REFUSED_INVALID_UTF8',
        message: 'File is not valid UTF-8 text. Refused fail-closed.',
        quarantined: false,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  // Correction (1): PC-001 fail-closed scan on filename + decoded text BEFORE JSON parse, hashing, or persist
  const causalHits = detectProhibitedCausalPredicate(`${sanitizedName}\n${decodedText}`);
  if (causalHits.length > 0) {
    return {
      ok: false,
      rejection: {
        original_name: originalName,
        sanitized_name: sanitizedName,
        reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        message: `PC-001 fail-closed rejection: prohibited causal predicate(s) detected (${causalHits.join(', ')}). Refused and quarantined — never downgraded to RELATED_TO.`,
        quarantined: true,
        prohibited_predicates: causalHits,
        retrieval_timestamp: retrievalTimestamp,
      },
    };
  }

  // Correction (4): For .json files, enforce fail-closed strict JSON parse BEFORE hashing
  // (rejects NaN, Infinity, -Infinity, numeric overflow, and duplicate keys at any depth).
  if (ext === '.json') {
    try {
      parseStrictJsonFailClosed(decodedText);
    } catch (err) {
      const code: StageRejectionCode =
        err instanceof CanonicalJsonError &&
        (err.code === 'REFUSED_DUPLICATE_JSON_KEY' ||
          err.code === 'REFUSED_NON_FINITE_NUMBER' ||
          err.code === 'REFUSED_INVALID_JSON')
          ? err.code
          : 'REFUSED_INVALID_JSON';
      return {
        ok: false,
        rejection: {
          original_name: originalName,
          sanitized_name: sanitizedName,
          reason_code: code,
          message:
            err instanceof Error
              ? err.message
              : 'JSON file failed strict fail-closed validation before hashing.',
          quarantined:
            code === 'REFUSED_DUPLICATE_JSON_KEY' || code === 'REFUSED_NON_FINITE_NUMBER',
          retrieval_timestamp: retrievalTimestamp,
        },
      };
    }
  }

  // Correction (2): Strip caller-supplied VERIFIED_FACT before hashing or persisting
  const vfStrip = stripCallerVerifiedFact(decodedText);
  const finalContent = vfStrip.cleaned;
  const finalBytes = vfStrip.stripped ? new TextEncoder().encode(finalContent) : bytes;

  const sha256 = await sha256Hex(finalBytes);
  const sourceId = `STAGED-${sha256.slice(0, 12).toUpperCase()}`;

  const record: StagedFileRecord = {
    id: `staged:${sha256.slice(0, 16)}:${sanitizedName}`,
    source_id: sourceId,
    source_locator: `staged://local/${sanitizedName}`,
    filename: sanitizedName,
    extension: ext as AllowedStagedExtension,
    bytes: finalBytes.byteLength,
    sha256,
    retrieval_timestamp: retrievalTimestamp,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    staging_label: STAGED_LOCAL_LABEL,
    canonical: false,
    content: finalContent,
    ...(vfStrip.stripped
      ? {
          verified_fact_stripped: true,
          verified_fact_strip_count: vfStrip.count,
        }
      : {}),
  };

  return { ok: true, record };
}

/**
 * Wrap non-Markdown staged text safely in a fenced code block for MarkdownRenderer
 * so all staged previews render exclusively through MarkdownRenderer's escaped token pipeline.
 */
export function formatStagedPreviewMarkdown(file: Pick<StagedFileRecord, 'extension' | 'content'>): string {
  if (file.extension === '.md') {
    return file.content;
  }
  const backtickRuns = file.content.match(/`+/g) || [];
  const maxRun = backtickRuns.reduce((max, run) => Math.max(max, run.length), 2);
  const fence = '`'.repeat(maxRun + 1);
  const lang = file.extension === '.json' ? 'json' : file.extension === '.csv' ? 'csv' : 'text';
  return `${fence}${lang}\n${file.content}\n${fence}`;
}

export function formatStagedBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// =========================================================================
// IndexedDB Storage Layer (strictly client-local browser IDB only;
// never synced to server / GitHub / Firebase / Neo4j)
// =========================================================================

function resolveIndexedDB(override?: IDBFactory): IDBFactory {
  const factory = override ?? (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined);
  if (!factory) {
    throw new Error('IndexedDB is unavailable in this browser context.');
  }
  return factory;
}

function openStagedDb(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = resolveIndexedDB(idbFactory);
  return new Promise((resolve, reject) => {
    const req = factory.open(STAGED_DB_NAME, STAGED_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STAGED_STORE_NAME)) {
        db.createObjectStore(STAGED_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB staged store.'));
  });
}

function runTx<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STAGED_STORE_NAME, mode);
    const store = tx.objectStore(STAGED_STORE_NAME);
    const req = executor(store);
    let resultValue: T;
    req.onsuccess = () => {
      resultValue = req.result;
    };
    req.onerror = () => {
      reject(req.error || new Error('IndexedDB request failed.'));
    };
    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

/**
 * Re-validate and sanitize a persisted IndexedDB staged record on load (Corrections 1, 2, 4):
 * - Excludes tampered records containing PC-001 prohibited causal predicates fail-closed.
 * - Excludes tampered .json records with duplicate keys or non-finite numbers fail-closed.
 * - Strips any caller/tampered VERIFIED_FACT tokens and enforces STAGED_UNVERIFIED / canonical=false.
 */
export function revalidatePersistedStagedRecord(
  rawRow: unknown
): Readonly<StagedFileRecord> | null {
  if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) {
    return null;
  }
  const row = rawRow as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    typeof row.filename !== 'string' ||
    typeof row.content !== 'string' ||
    typeof row.sha256 !== 'string' ||
    typeof row.retrieval_timestamp !== 'string'
  ) {
    return null;
  }

  const sanitizedName = sanitizeStagedFilename(row.filename);
  const ext = getLowercaseExtension(sanitizedName);
  if (!sanitizedName || !ALLOWED_EXTENSION_SET.has(ext)) {
    return null;
  }

  // Correction (1): Refuse tampered persisted records containing PC-001 prohibited causal predicates
  if (detectProhibitedCausalPredicate(`${sanitizedName}\n${row.content}`).length > 0) {
    return null;
  }

  // Correction (4): Refuse tampered persisted .json records with duplicate keys or NaN/Infinity
  if (ext === '.json') {
    try {
      parseStrictJsonFailClosed(row.content);
    } catch {
      return null;
    }
  }

  // Correction (2): Strip any VERIFIED_FACT present in persisted content or tampered epistemic metadata
  const vfContent = stripCallerVerifiedFact(row.content);
  const rawEpistemicTag = typeof row.epistemic_tag === 'string' ? row.epistemic_tag : '';
  const rawStagingLabel = typeof row.staging_label === 'string' ? row.staging_label : '';
  const rawTagHadVerifiedFact =
    /\bVERIFIED_FACT\b/.test(rawEpistemicTag) || /\bVERIFIED_FACT\b/.test(rawStagingLabel);
  const priorStripped = row.verified_fact_stripped === true;
  const priorCount =
    typeof row.verified_fact_strip_count === 'number' && Number.isFinite(row.verified_fact_strip_count)
      ? row.verified_fact_strip_count
      : 0;
  const anyStripped = priorStripped || vfContent.stripped || rawTagHadVerifiedFact;
  const totalStripCount = priorCount + vfContent.count + (rawTagHadVerifiedFact ? 1 : 0);

  const safeBytes =
    typeof row.bytes === 'number' && Number.isFinite(row.bytes) && row.bytes >= 0
      ? row.bytes
      : new TextEncoder().encode(vfContent.cleaned).byteLength;

  const cleanedRecord: StagedFileRecord = {
    id: row.id,
    source_id:
      typeof row.source_id === 'string' && row.source_id.trim()
        ? stripCallerVerifiedFact(row.source_id).cleaned
        : `STAGED-${row.sha256.slice(0, 12).toUpperCase()}`,
    source_locator: `staged://local/${sanitizedName}`,
    filename: sanitizedName,
    extension: ext as AllowedStagedExtension,
    bytes: safeBytes,
    sha256: row.sha256.toLowerCase(),
    retrieval_timestamp: row.retrieval_timestamp,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    staging_label: STAGED_LOCAL_LABEL,
    canonical: false,
    content: vfContent.cleaned,
    ...(anyStripped
      ? {
          verified_fact_stripped: true,
          verified_fact_strip_count: totalStripCount,
        }
      : {}),
  };

  return Object.freeze(cleanedRecord);
}

/**
 * Clean read-only selector for Steps 2/3 (zero mutation side effects).
 * Opens a 'readonly' IndexedDB transaction, re-validates & strips every loaded record
 * fail-closed, and returns frozen copies sorted newest-first.
 */
export async function getStagedFiles(
  idbFactory?: IDBFactory
): Promise<ReadonlyArray<Readonly<StagedFileRecord>>> {
  const db = await openStagedDb(idbFactory);
  try {
    const rows = await runTx<unknown[]>(db, 'readonly', (store) => store.getAll());
    const validated: Readonly<StagedFileRecord>[] = [];
    for (const row of rows || []) {
      const checked = revalidatePersistedStagedRecord(row);
      if (checked) {
        validated.push(checked);
      }
    }
    validated.sort((a, b) => b.retrieval_timestamp.localeCompare(a.retrieval_timestamp));
    return Object.freeze(validated);
  } finally {
    db.close();
  }
}

export async function listStagedFiles(idbFactory?: IDBFactory): Promise<StagedFileRecord[]> {
  const rows = await getStagedFiles(idbFactory);
  return rows.map((row) => ({ ...row }));
}

async function putStagedFile(
  record: StagedFileRecord,
  idbFactory?: IDBFactory
): Promise<void> {
  const db = await openStagedDb(idbFactory);
  try {
    await runTx(db, 'readwrite', (store) => store.put(record));
  } finally {
    db.close();
  }
}

export async function removeStagedFile(id: string, idbFactory?: IDBFactory): Promise<void> {
  const db = await openStagedDb(idbFactory);
  try {
    await runTx(db, 'readwrite', (store) => store.delete(id));
  } finally {
    db.close();
  }
}

export async function clearStagedFiles(idbFactory?: IDBFactory): Promise<void> {
  const db = await openStagedDb(idbFactory);
  try {
    await runTx(db, 'readwrite', (store) => store.clear());
  } finally {
    db.close();
  }
}

export async function stageFilesBatch(
  inputs: RawFileInput[],
  idbFactory?: IDBFactory,
  nowUtc?: string
): Promise<StageBatchResult> {
  const existing = await listStagedFiles(idbFactory);
  const byId = new Map<string, StagedFileRecord>();
  for (const item of existing) {
    byId.set(item.id, item);
  }

  let runningTotalBytes = existing.reduce((sum, item) => sum + item.bytes, 0);
  const accepted: StagedFileRecord[] = [];
  const rejected: StagedFileRejection[] = [];

  for (const input of inputs) {
    const validated = await validateStagedFileInput(input, nowUtc);
    if (!validated.ok) {
      rejected.push(validated.rejection);
      continue;
    }

    const candidate = validated.record;
    const prior = byId.get(candidate.id);
    const nextFileCount = prior ? byId.size : byId.size + 1;
    const nextTotalBytes = prior
      ? runningTotalBytes - prior.bytes + candidate.bytes
      : runningTotalBytes + candidate.bytes;

    if (nextFileCount > MAX_STAGED_FILES) {
      rejected.push({
        original_name: input.name,
        sanitized_name: candidate.filename,
        reason_code: 'REFUSED_MAX_FILES_EXCEEDED',
        message: `Staged file limit reached (${MAX_STAGED_FILES} files max). Remove or clear staged files first.`,
        quarantined: false,
        retrieval_timestamp: candidate.retrieval_timestamp,
      });
      continue;
    }

    if (nextTotalBytes > MAX_STAGED_TOTAL_BYTES) {
      rejected.push({
        original_name: input.name,
        sanitized_name: candidate.filename,
        reason_code: 'REFUSED_MAX_TOTAL_BYTES_EXCEEDED',
        message: `Total staged storage cap exceeded (5 MB max). Remove or clear staged files first.`,
        quarantined: false,
        retrieval_timestamp: candidate.retrieval_timestamp,
      });
      continue;
    }

    await putStagedFile(candidate, idbFactory);
    byId.set(candidate.id, candidate);
    runningTotalBytes = nextTotalBytes;
    accepted.push(candidate);
  }

  const allStaged = await listStagedFiles(idbFactory);
  return { accepted, rejected, allStaged };
}

export async function readBrowserFileToRawInput(file: File): Promise<RawFileInput> {
  const buf = await file.arrayBuffer();
  return {
    name: file.name,
    bytes: new Uint8Array(buf),
    type: file.type,
  };
}
