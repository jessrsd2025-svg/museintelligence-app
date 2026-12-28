import {
  CanonicalJsonError,
  canonicalizeJsonRFC8785,
  canonicalSha256RFC8785,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';
import {
  CANONICAL_PROVENANCE_LABEL,
  GENERATED_OUTPUT_LABEL,
  scanRawTextPC001,
} from './promptRetrieval.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from './stagedFiles.ts';

// =========================================================================
// 1. SVG MCP READ-Above / Staged WRITE-Below Boundary Enforcer (Executable)
// =========================================================================

export type BoundaryZone = 'ABOVE_BOUNDARY_SVG_MCP' | 'BELOW_BOUNDARY_STAGED_LOCAL';
export type BoundaryOperation = 'READ' | 'STAGED_WRITE' | 'WRITE' | 'MUTATE' | 'DELETE';

export interface BoundaryCheckInput {
  zone: BoundaryZone;
  operation: BoundaryOperation;
  target: string;
}

export interface BoundaryCheckResult {
  ok: boolean;
  zone: BoundaryZone;
  operation: BoundaryOperation;
  target: string;
  provenance_label: typeof CANONICAL_PROVENANCE_LABEL | typeof STAGED_LOCAL_LABEL;
  canonical_writes: 0;
  reason_code:
    | null
    | 'REFUSED_ABOVE_BOUNDARY_WRITE'
    | 'REFUSED_UNSUPPORTED_BELOW_BOUNDARY_MUTATION'
    | 'PC001_PROHIBITED_CAUSAL_PREDICATE';
  quarantined: boolean;
  message: string;
}

/**
 * Enforces the strict SVG MCP architectural boundary:
 * - ABOVE_BOUNDARY_SVG_MCP: strictly READ-only (canonical corpus / SVG MCP views).
 *   Any WRITE / STAGED_WRITE / MUTATE / DELETE above boundary fails closed.
 * - BELOW_BOUNDARY_STAGED_LOCAL: permits READ and STAGED_WRITE strictly to client-local
 *   non-canonical IndexedDB staging (zero canonical writes).
 */
export function enforceBoundaryOperation(input: BoundaryCheckInput): BoundaryCheckResult {
  const target = typeof input.target === 'string' ? input.target.trim().slice(0, 200) : '';
  const pc001 = scanRawTextPC001(target);
  if (!pc001.ok) {
    return {
      ok: false,
      zone: input.zone,
      operation: input.operation,
      target,
      provenance_label:
        input.zone === 'ABOVE_BOUNDARY_SVG_MCP'
          ? CANONICAL_PROVENANCE_LABEL
          : STAGED_LOCAL_LABEL,
      canonical_writes: 0,
      reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      quarantined: true,
      message: pc001.message || 'PC-001 fail-closed rejection on boundary target.',
    };
  }

  if (input.zone === 'ABOVE_BOUNDARY_SVG_MCP') {
    if (input.operation !== 'READ') {
      return {
        ok: false,
        zone: input.zone,
        operation: input.operation,
        target,
        provenance_label: CANONICAL_PROVENANCE_LABEL,
        canonical_writes: 0,
        reason_code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        message: `Fail-closed boundary violation: operation "${input.operation}" refused above SVG MCP boundary (target="${target || 'unspecified'}"). Above-boundary SVG MCP is strictly READ-only; writes are permitted only below boundary in local staging.`,
      };
    }
    return {
      ok: true,
      zone: input.zone,
      operation: 'READ',
      target,
      provenance_label: CANONICAL_PROVENANCE_LABEL,
      canonical_writes: 0,
      reason_code: null,
      quarantined: false,
      message: 'Above-boundary SVG MCP READ permitted (strictly read-only, canonical_writes=0).',
    };
  }

  if (input.operation === 'READ' || input.operation === 'STAGED_WRITE') {
    return {
      ok: true,
      zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: input.operation,
      target,
      provenance_label: STAGED_LOCAL_LABEL,
      canonical_writes: 0,
      reason_code: null,
      quarantined: false,
      message: `Below-boundary local staging ${input.operation} permitted (non-canonical client IndexedDB only, canonical_writes=0).`,
    };
  }

  return {
    ok: false,
    zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    operation: input.operation,
    target,
    provenance_label: STAGED_LOCAL_LABEL,
    canonical_writes: 0,
    reason_code: 'REFUSED_UNSUPPORTED_BELOW_BOUNDARY_MUTATION',
    quarantined: true,
    message: `Fail-closed refusal: below-boundary staging permits READ or STAGED_WRITE only (got "${input.operation}").`,
  };
}

// =========================================================================
// 2. Veritas Native MCP Non-Source-Identity Guard (Unverified, Non-Simulated)
// =========================================================================

export const VERITAS_NATIVE_MCP_STATUS = 'UNVERIFIED' as const;

export interface VeritasIdentityGuardResult {
  ok: boolean;
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  veritas_is_source_identity: false;
  simulated: false;
  reason_code: null | 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY';
  quarantined: boolean;
  message: string;
}

const VERITAS_AS_IDENTITY_REGEX =
  /^(veritas[-_:/]|mcp:\/\/veritas\b|veritas_native_mcp\b)/i;

/**
 * Executable guard enforcing that Veritas native MCP is NOT source identity and
 * remains UNVERIFIED in this runtime (never simulated).
 * Rejects any caller/provenance claim that attempts to treat Veritas native MCP
 * transport as an authoritative source_id or source_locator.
 */
export function assertNotVeritasSourceIdentity(params: {
  source_id?: string | null;
  source_locator?: string | null;
  claimed_veritas_source_identity?: boolean;
}): VeritasIdentityGuardResult {
  const srcId = (params.source_id || '').trim();
  const srcLoc = (params.source_locator || '').trim();
  const claimsVeritasIdentity =
    params.claimed_veritas_source_identity === true ||
    VERITAS_AS_IDENTITY_REGEX.test(srcId) ||
    VERITAS_AS_IDENTITY_REGEX.test(srcLoc);

  if (claimsVeritasIdentity) {
    return {
      ok: false,
      veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
      veritas_is_source_identity: false,
      simulated: false,
      reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
      quarantined: true,
      message:
        'Fail-closed refusal: Veritas native MCP is NOT source identity and is UNVERIFIED in this runtime (not simulated). Supply pinned source_id + source_locator + retrieval_timestamp provenance triad.',
    };
  }

  return {
    ok: true,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    simulated: false,
    reason_code: null,
    quarantined: false,
    message:
      'Provenance identity guard passed: Veritas native MCP is UNVERIFIED (not simulated) and is not treated as source identity.',
  };
}

// =========================================================================
// 3. Digital Twin Preflight Shadow Evaluator (Preflight Shadows, NOT Signers)
// =========================================================================

export interface DigitalTwinPreflightInput {
  twin_id: string;
  prompt: string;
  canonical_ref_ids: ReadonlyArray<string>;
  staged_ref_digests: ReadonlyArray<{ filename: string; sha256: string }>;
  boundary_zone?: BoundaryZone;
  boundary_operation?: BoundaryOperation;
  request_signature?: boolean;
  claim_signer_authority?: boolean;
  utc_timestamp?: string;
}

export interface DigitalTwinPreflightResult {
  ok: boolean;
  twin_id: string;
  role: 'PREFLIGHT_SHADOW';
  can_sign: false;
  gate_e3_authority: false;
  output_label: typeof GENERATED_OUTPUT_LABEL;
  epistemic_tag: 'GENERATED_ANALYSIS';
  canonical: false;
  canonical_writes: 0;
  canonicalization: 'RFC8785';
  utc_timestamp: string;
  verified_fact_stripped: boolean;
  boundary_check: BoundaryCheckResult;
  veritas_guard: VeritasIdentityGuardResult;
  reason_code:
    | null
    | 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED'
    | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
    | 'REFUSED_ABOVE_BOUNDARY_WRITE'
    | 'REFUSED_UNSUPPORTED_BELOW_BOUNDARY_MUTATION'
    | 'REFUSED_NON_FINITE_NUMBER'
    | 'REFUSED_INVALID_SHADOW_INPUT';
  quarantined: boolean;
  message: string;
  shadow_canonical_json?: string;
  shadow_canonical_sha256?: string;
}

function buildPreflightShadowCore(input: DigitalTwinPreflightInput): {
  result?: DigitalTwinPreflightResult;
  canonicalJson?: string;
  twinId: string;
  utc: string;
  verifiedFactStripped: boolean;
  boundaryCheck: BoundaryCheckResult;
  veritasGuard: VeritasIdentityGuardResult;
} {
  const utc = input.utc_timestamp || new Date().toISOString();
  const twinId = (input.twin_id || 'TWIN-PREFLIGHT-SHADOW-01').trim().slice(0, 80);
  const boundaryCheck = enforceBoundaryOperation({
    zone: input.boundary_zone || 'BELOW_BOUNDARY_STAGED_LOCAL',
    operation: input.boundary_operation || 'READ',
    target: `digital_twin:${twinId}`,
  });
  const veritasGuard = assertNotVeritasSourceIdentity({
    source_id: twinId,
    source_locator: `shadow://preflight/${twinId}`,
  });

  // Fail-closed: Digital twins are preflight shadows, NEVER signers or Gate E3 authorities
  if (input.request_signature === true || input.claim_signer_authority === true) {
    return {
      twinId,
      utc,
      verifiedFactStripped: false,
      boundaryCheck,
      veritasGuard,
      result: {
        ok: false,
        twin_id: twinId,
        role: 'PREFLIGHT_SHADOW',
        can_sign: false,
        gate_e3_authority: false,
        output_label: GENERATED_OUTPUT_LABEL,
        epistemic_tag: 'GENERATED_ANALYSIS',
        canonical: false,
        canonical_writes: 0,
        canonicalization: 'RFC8785',
        utc_timestamp: utc,
        verified_fact_stripped: false,
        boundary_check: boundaryCheck,
        veritas_guard: veritasGuard,
        reason_code: 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED',
        quarantined: true,
        message:
          'Fail-closed refusal: digital twins are preflight shadows ONLY and NEVER signers or Gate E3 authorities (can_sign=false).',
      },
    };
  }

  // PC-001 fail-closed check before any canonicalization or shadow evaluation
  const rawComposite = [
    twinId,
    input.prompt || '',
    ...(input.canonical_ref_ids || []),
    ...(input.staged_ref_digests || []).map((s) => `${s.filename}:${s.sha256}`),
  ].join('\n');
  const pc001 = scanRawTextPC001(rawComposite);
  if (!pc001.ok) {
    return {
      twinId,
      utc,
      verifiedFactStripped: false,
      boundaryCheck,
      veritasGuard,
      result: {
        ok: false,
        twin_id: twinId,
        role: 'PREFLIGHT_SHADOW',
        can_sign: false,
        gate_e3_authority: false,
        output_label: GENERATED_OUTPUT_LABEL,
        epistemic_tag: 'GENERATED_ANALYSIS',
        canonical: false,
        canonical_writes: 0,
        canonicalization: 'RFC8785',
        utc_timestamp: utc,
        verified_fact_stripped: false,
        boundary_check: boundaryCheck,
        veritas_guard: veritasGuard,
        reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        quarantined: true,
        message: pc001.message || 'PC-001 fail-closed abort during digital twin preflight shadow.',
      },
    };
  }

  if (!boundaryCheck.ok) {
    return {
      twinId,
      utc,
      verifiedFactStripped: false,
      boundaryCheck,
      veritasGuard,
      result: {
        ok: false,
        twin_id: twinId,
        role: 'PREFLIGHT_SHADOW',
        can_sign: false,
        gate_e3_authority: false,
        output_label: GENERATED_OUTPUT_LABEL,
        epistemic_tag: 'GENERATED_ANALYSIS',
        canonical: false,
        canonical_writes: 0,
        canonicalization: 'RFC8785',
        utc_timestamp: utc,
        verified_fact_stripped: false,
        boundary_check: boundaryCheck,
        veritas_guard: veritasGuard,
        reason_code:
          boundaryCheck.reason_code || 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        message: boundaryCheck.message,
      },
    };
  }

  const promptStrip = stripCallerVerifiedFact(input.prompt || '');
  const shadowPayload = {
    twin_id: twinId,
    role: 'PREFLIGHT_SHADOW',
    can_sign: false,
    gate_e3_authority: false,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    boundary_zone: boundaryCheck.zone,
    boundary_operation: boundaryCheck.operation,
    canonical_writes: 0,
    utc_timestamp: utc,
    sanitized_prompt: promptStrip.cleaned,
    canonical_ref_ids: [...(input.canonical_ref_ids || [])].sort(),
    staged_ref_digests: [...(input.staged_ref_digests || [])].sort((a, b) =>
      a.sha256.localeCompare(b.sha256)
    ),
  };

  try {
    const canonicalJson = canonicalizeJsonRFC8785(shadowPayload);
    return {
      twinId,
      utc,
      verifiedFactStripped: promptStrip.stripped,
      boundaryCheck,
      veritasGuard,
      canonicalJson,
    };
  } catch (err) {
    const code =
      err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER'
        ? 'REFUSED_NON_FINITE_NUMBER'
        : 'REFUSED_INVALID_SHADOW_INPUT';
    return {
      twinId,
      utc,
      verifiedFactStripped: promptStrip.stripped,
      boundaryCheck,
      veritasGuard,
      result: {
        ok: false,
        twin_id: twinId,
        role: 'PREFLIGHT_SHADOW',
        can_sign: false,
        gate_e3_authority: false,
        output_label: GENERATED_OUTPUT_LABEL,
        epistemic_tag: 'GENERATED_ANALYSIS',
        canonical: false,
        canonical_writes: 0,
        canonicalization: 'RFC8785',
        utc_timestamp: utc,
        verified_fact_stripped: promptStrip.stripped,
        boundary_check: boundaryCheck,
        veritas_guard: veritasGuard,
        reason_code: code,
        quarantined: true,
        message: err instanceof Error ? err.message : 'Digital twin shadow canonicalization failed.',
      },
    };
  }
}

/**
 * Synchronous RFC 8785 preflight shadow evaluator (used directly by server.ts with Node crypto sha256).
 */
export function evaluatePreflightShadowSync(
  input: DigitalTwinPreflightInput,
  sha256Fn: (text: string) => string
): DigitalTwinPreflightResult {
  const core = buildPreflightShadowCore(input);
  if (core.result) return core.result;
  const canonicalJson = core.canonicalJson || '';
  return {
    ok: true,
    twin_id: core.twinId,
    role: 'PREFLIGHT_SHADOW',
    can_sign: false,
    gate_e3_authority: false,
    output_label: GENERATED_OUTPUT_LABEL,
    epistemic_tag: 'GENERATED_ANALYSIS',
    canonical: false,
    canonical_writes: 0,
    canonicalization: 'RFC8785',
    utc_timestamp: core.utc,
    verified_fact_stripped: core.verifiedFactStripped,
    boundary_check: core.boundaryCheck,
    veritas_guard: core.veritasGuard,
    reason_code: null,
    quarantined: false,
    message:
      'Digital twin preflight shadow evaluated (NON_SIGNER, can_sign=false, gate_e3_authority=false, canonical_writes=0).',
    shadow_canonical_json: canonicalJson,
    shadow_canonical_sha256: sha256Fn(canonicalJson),
  };
}

/**
 * Async RFC 8785 preflight shadow evaluator using Web Crypto (used in browser PromptWindowPage + tests).
 */
export async function runDigitalTwinPreflightShadow(
  input: DigitalTwinPreflightInput
): Promise<DigitalTwinPreflightResult> {
  const core = buildPreflightShadowCore(input);
  if (core.result) return core.result;
  const canonicalJson = core.canonicalJson || '';
  const { sha256 } = await canonicalSha256RFC8785(JSON.parse(canonicalJson));
  return {
    ok: true,
    twin_id: core.twinId,
    role: 'PREFLIGHT_SHADOW',
    can_sign: false,
    gate_e3_authority: false,
    output_label: GENERATED_OUTPUT_LABEL,
    epistemic_tag: 'GENERATED_ANALYSIS',
    canonical: false,
    canonical_writes: 0,
    canonicalization: 'RFC8785',
    utc_timestamp: core.utc,
    verified_fact_stripped: core.verifiedFactStripped,
    boundary_check: core.boundaryCheck,
    veritas_guard: core.veritasGuard,
    reason_code: null,
    quarantined: false,
    message:
      'Digital twin preflight shadow evaluated (NON_SIGNER, can_sign=false, gate_e3_authority=false, canonical_writes=0).',
    shadow_canonical_json: canonicalJson,
    shadow_canonical_sha256: sha256,
  };
}

// =========================================================================
// 4. Persistent Coordination Runtime Ledger (Client-Local IndexedDB Only)
//    Strictly BELOW boundary (STAGED_LOCAL / NON_CANONICAL), zero browser web storage
// =========================================================================

export const COORDINATION_DB_NAME = 'museintelligence-coordination-v1';
export const COORDINATION_STORE_NAME = 'coordination_entries';
export const COORDINATION_DB_VERSION = 1;
export const MAX_COORDINATION_ENTRIES = 50;

export interface CoordinationEntryInput {
  dispatch_id: string;
  kind: 'PROMPT_DISPATCH_RECEIPT' | 'PREFLIGHT_SHADOW' | 'STEP5_PACKAGE_PLAN';
  provider: 'gemini' | 'openai' | 'local_preflight';
  model_id: string;
  summary: string;
  canonical_ref_count: number;
  staged_ref_count: number;
  receipt_sha256: string;
  utc_timestamp?: string;
}

export interface CoordinationLedgerEntry {
  id: string;
  dispatch_id: string;
  kind: CoordinationEntryInput['kind'];
  provider: CoordinationEntryInput['provider'];
  model_id: string;
  summary: string;
  canonical_ref_count: number;
  staged_ref_count: number;
  receipt_sha256: string;
  entry_canonical_sha256: string;
  canonicalization: 'RFC8785';
  utc_timestamp: string;
  boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL';
  staging_label: typeof STAGED_LOCAL_LABEL;
  epistemic_tag: typeof STAGED_EPISTEMIC_TAG;
  canonical: false;
  can_sign: false;
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  verified_fact_stripped?: boolean;
}

export type RecordCoordinationResult =
  | { ok: true; entry: Readonly<CoordinationLedgerEntry> }
  | {
      ok: false;
      reason_code:
        | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
        | 'REFUSED_ABOVE_BOUNDARY_WRITE'
        | 'REFUSED_NON_FINITE_NUMBER'
        | 'INDEXEDDB_UNAVAILABLE';
      quarantined: boolean;
      message: string;
    };

function resolveCoordinationIDB(override?: IDBFactory): IDBFactory {
  const factory = override ?? (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined);
  if (!factory) {
    throw new Error('IndexedDB is unavailable in this browser context.');
  }
  return factory;
}

function openCoordinationDb(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = resolveCoordinationIDB(idbFactory);
  return new Promise((resolve, reject) => {
    const req = factory.open(COORDINATION_DB_NAME, COORDINATION_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(COORDINATION_STORE_NAME)) {
        db.createObjectStore(COORDINATION_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('Failed to open IndexedDB coordination store.'));
  });
}

function runCoordinationTx<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(COORDINATION_STORE_NAME, mode);
    const store = tx.objectStore(COORDINATION_STORE_NAME);
    const req = executor(store);
    let resultValue: T;
    req.onsuccess = () => {
      resultValue = req.result;
    };
    req.onerror = () => reject(req.error || new Error('IndexedDB coordination request failed.'));
    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error || new Error('IndexedDB coordination transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB coordination transaction aborted.'));
  });
}

/**
 * Re-validate and strip a persisted coordination record on load (Corrections 1, 2, 4).
 */
export function revalidatePersistedCoordinationEntry(
  rawRow: unknown
): Readonly<CoordinationLedgerEntry> | null {
  if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) return null;
  const row = rawRow as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    typeof row.dispatch_id !== 'string' ||
    typeof row.summary !== 'string' ||
    typeof row.model_id !== 'string' ||
    typeof row.receipt_sha256 !== 'string' ||
    typeof row.entry_canonical_sha256 !== 'string' ||
    typeof row.utc_timestamp !== 'string'
  ) {
    return null;
  }

  // Correction (1): Drop tampered persisted entries containing PC-001 causal predicates
  const pc001 = scanRawTextPC001(`${row.dispatch_id}\n${row.model_id}\n${row.summary}`);
  if (!pc001.ok) return null;

  // Correction (4): Require finite non-negative integer counts
  if (
    typeof row.canonical_ref_count !== 'number' ||
    !Number.isFinite(row.canonical_ref_count) ||
    row.canonical_ref_count < 0 ||
    typeof row.staged_ref_count !== 'number' ||
    !Number.isFinite(row.staged_ref_count) ||
    row.staged_ref_count < 0
  ) {
    return null;
  }

  // Correction (2): Strip tampered VERIFIED_FACT and force STAGED_UNVERIFIED / canonical=false / can_sign=false
  const sumStrip = stripCallerVerifiedFact(row.summary);
  const rawTagHasVf =
    (typeof row.epistemic_tag === 'string' && /\bVERIFIED_FACT\b/.test(row.epistemic_tag)) ||
    (typeof row.staging_label === 'string' && /\bVERIFIED_FACT\b/.test(row.staging_label));
  const stripped = Boolean(row.verified_fact_stripped || sumStrip.stripped || rawTagHasVf);

  const validKind: CoordinationEntryInput['kind'] =
    row.kind === 'PROMPT_DISPATCH_RECEIPT' ||
    row.kind === 'PREFLIGHT_SHADOW' ||
    row.kind === 'STEP5_PACKAGE_PLAN'
      ? row.kind
      : 'PREFLIGHT_SHADOW';

  const validProvider: CoordinationEntryInput['provider'] =
    row.provider === 'gemini' || row.provider === 'openai' ? row.provider : 'local_preflight';

  return Object.freeze({
    id: row.id,
    dispatch_id: row.dispatch_id,
    kind: validKind,
    provider: validProvider,
    model_id: stripCallerVerifiedFact(row.model_id).cleaned,
    summary: sumStrip.cleaned.slice(0, 400),
    canonical_ref_count: row.canonical_ref_count,
    staged_ref_count: row.staged_ref_count,
    receipt_sha256: row.receipt_sha256.toLowerCase(),
    entry_canonical_sha256: row.entry_canonical_sha256.toLowerCase(),
    canonicalization: 'RFC8785' as const,
    utc_timestamp: row.utc_timestamp,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL' as const,
    staging_label: STAGED_LOCAL_LABEL,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    canonical: false as const,
    can_sign: false as const,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    ...(stripped ? { verified_fact_stripped: true } : {}),
  });
}

/**
 * Persist a coordination runtime entry below the boundary in client IndexedDB.
 * Enforces boundary check -> PC-001 scan, strips caller VERIFIED_FACT, RFC 8785 hash BEFORE IndexedDB put.
 */
export async function recordCoordinationEntry(
  input: CoordinationEntryInput,
  idbFactory?: IDBFactory
): Promise<RecordCoordinationResult> {
  const boundary = enforceBoundaryOperation({
    zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    operation: 'STAGED_WRITE',
    target: `coordination_entry:${input.dispatch_id}`,
  });
  if (!boundary.ok) {
    return {
      ok: false,
      reason_code:
        boundary.reason_code === 'PC001_PROHIBITED_CAUSAL_PREDICATE'
          ? 'PC001_PROHIBITED_CAUSAL_PREDICATE'
          : 'REFUSED_ABOVE_BOUNDARY_WRITE',
      quarantined: true,
      message: boundary.message,
    };
  }

  // PC-001 scan BEFORE hashing or persisting to IndexedDB
  const pc001 = scanRawTextPC001(`${input.dispatch_id}\n${input.model_id}\n${input.summary}`);
  if (!pc001.ok) {
    return {
      ok: false,
      reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      quarantined: true,
      message: pc001.message || 'PC-001 fail-closed rejection before coordination persist.',
    };
  }

  if (
    !Number.isFinite(input.canonical_ref_count) ||
    input.canonical_ref_count < 0 ||
    !Number.isFinite(input.staged_ref_count) ||
    input.staged_ref_count < 0
  ) {
    return {
      ok: false,
      reason_code: 'REFUSED_NON_FINITE_NUMBER',
      quarantined: true,
      message: 'Non-finite or negative reference count refused fail-closed before hashing.',
    };
  }

  const utc = input.utc_timestamp || new Date().toISOString();
  const summaryStrip = stripCallerVerifiedFact(input.summary.slice(0, 400));
  const modelStrip = stripCallerVerifiedFact(input.model_id.slice(0, 128));
  const stripped = summaryStrip.stripped || modelStrip.stripped;

  const coreObj = {
    dispatch_id: input.dispatch_id.slice(0, 128),
    kind: input.kind,
    provider: input.provider,
    model_id: modelStrip.cleaned,
    summary: summaryStrip.cleaned,
    canonical_ref_count: input.canonical_ref_count,
    staged_ref_count: input.staged_ref_count,
    receipt_sha256: input.receipt_sha256.toLowerCase(),
    utc_timestamp: utc,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    canonical: false,
    can_sign: false,
  };

  let entryCanonicalSha256: string;
  try {
    const hashed = await canonicalSha256RFC8785(coreObj);
    entryCanonicalSha256 = hashed.sha256;
  } catch (err) {
    return {
      ok: false,
      reason_code: 'REFUSED_NON_FINITE_NUMBER',
      quarantined: true,
      message: err instanceof Error ? err.message : 'RFC 8785 canonicalization failed.',
    };
  }

  const record: CoordinationLedgerEntry = {
    id: `coord:${entryCanonicalSha256.slice(0, 20)}`,
    dispatch_id: coreObj.dispatch_id,
    kind: input.kind,
    provider: input.provider,
    model_id: coreObj.model_id,
    summary: coreObj.summary,
    canonical_ref_count: coreObj.canonical_ref_count,
    staged_ref_count: coreObj.staged_ref_count,
    receipt_sha256: coreObj.receipt_sha256,
    entry_canonical_sha256: entryCanonicalSha256,
    canonicalization: 'RFC8785',
    utc_timestamp: utc,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    staging_label: STAGED_LOCAL_LABEL,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    canonical: false,
    can_sign: false,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    ...(stripped ? { verified_fact_stripped: true } : {}),
  };

  let db: IDBDatabase;
  try {
    db = await openCoordinationDb(idbFactory);
  } catch (err) {
    return {
      ok: false,
      reason_code: 'INDEXEDDB_UNAVAILABLE',
      quarantined: false,
      message: err instanceof Error ? err.message : 'IndexedDB unavailable.',
    };
  }

  try {
    await runCoordinationTx(db, 'readwrite', (store) => store.put(record));
    return { ok: true, entry: Object.freeze(record) };
  } finally {
    db.close();
  }
}

/**
 * Clean read-only selector for persisted coordination ledger entries (zero mutation side effects).
 * Re-validates & strips every persisted row on load.
 */
export async function getCoordinationEntries(
  idbFactory?: IDBFactory
): Promise<ReadonlyArray<Readonly<CoordinationLedgerEntry>>> {
  const db = await openCoordinationDb(idbFactory);
  try {
    const rows = await runCoordinationTx<unknown[]>(db, 'readonly', (store) => store.getAll());
    const valid: Readonly<CoordinationLedgerEntry>[] = [];
    for (const row of rows || []) {
      const checked = revalidatePersistedCoordinationEntry(row);
      if (checked) valid.push(checked);
    }
    valid.sort((a, b) => b.utc_timestamp.localeCompare(a.utc_timestamp));
    return Object.freeze(valid.slice(0, MAX_COORDINATION_ENTRIES));
  } finally {
    db.close();
  }
}

export async function clearCoordinationEntries(idbFactory?: IDBFactory): Promise<void> {
  const db = await openCoordinationDb(idbFactory);
  try {
    await runCoordinationTx(db, 'readwrite', (store) => store.clear());
  } finally {
    db.close();
  }
}
