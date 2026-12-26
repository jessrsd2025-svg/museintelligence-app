import {
  CanonicalJsonError,
  canonicalSha256RFC8785,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';
import {
  assertNotVeritasSourceIdentity,
  enforceBoundaryOperation,
  VERITAS_NATIVE_MCP_STATUS,
} from './coordinationRuntime.ts';
import { buildDeterministicZip } from './deterministicZip.ts';
import {
  CANONICAL_PROVENANCE_LABEL,
  GENERATED_OUTPUT_LABEL,
  scanRawTextPC001,
} from './promptRetrieval.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from './stagedFiles.ts';
import { sha256Hex } from './validators.ts';

// =========================================================================
// Step 5 Executable MCP Package Generator (Aequitas 066 + ChatGPT-review.md)
// Transforms prompt + Q&A + staged + optional read-only jessrsd_svg inputs
// into deterministic:
//   1. call-for-tools.json  (RFC 8785, exact 5 canonical MCP tools only)
//   2. skills.md            (deterministic UTF-8 Markdown)
//   3. executable MCP .zip  (deterministic PKZIP binary, runnable cold-start)
// =========================================================================

export const CANONICAL_FIVE_MCP_TOOLS = [
  'graph_read',
  'provenance_verify',
  'pc001_audit',
  'propose_change',
  'commit_proposal',
] as const;

export type CanonicalMcpToolName = (typeof CANONICAL_FIVE_MCP_TOOLS)[number];

export const SVG_MCP_READ_ONLY_LABEL = 'SVG_MCP_READ_ONLY / CANONICAL_READ_SNAPSHOT' as const;

export const CHATGPT_REVIEW_AUTHORITATIVE_SHA256 =
  'fe3c6338bf6a18462450916b55dcbe2bf0afb3e52b03623ca141bab8b4407f14' as const;

export type Step5BundleRejectionCode =
  | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
  | 'REFUSED_SECRET_IN_BUNDLE_INPUT'
  | 'REFUSED_ABOVE_BOUNDARY_WRITE'
  | 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY'
  | 'REFUSED_INVALID_BUNDLE_INPUT'
  | 'REFUSED_NON_FINITE_NUMBER';

export interface Step5BundleFailure {
  ok: false;
  reason_code: Step5BundleRejectionCode;
  quarantined: boolean;
  message: string;
}

export interface Step5QaRecordInput {
  id: string;
  role: 'prompt' | 'response' | 'coordination_entry';
  summary: string;
  utc_timestamp: string;
  receipt_sha256?: string;
}

export interface Step5CanonicalRefInput {
  id: string;
  title: string;
  repoFullName: string;
  commitSha: string;
  path: string;
  sourceId?: string | null;
  excerpt: string;
}

export interface Step5StagedDocInput {
  id: string;
  filename: string;
  sha256: string;
  stagedAt: string;
  source_id: string;
  source_locator: string;
  bytes: number;
  content: string;
}

export interface Step5JessrsdSvgInput {
  path: string;
  commit_sha: string;
  source_id: string;
  source_locator: string;
  retrieval_timestamp: string;
  content: string;
  operation?: 'READ' | 'WRITE' | 'MUTATE' | 'DELETE' | 'STAGED_WRITE';
}

export interface Step5BundleInput {
  package_id?: string;
  version?: string;
  fixed_snapshot_utc: string;
  prompt: string;
  qa_history?: ReadonlyArray<Step5QaRecordInput>;
  canonical_refs?: ReadonlyArray<Step5CanonicalRefInput>;
  staged_files?: ReadonlyArray<Step5StagedDocInput>;
  jessrsd_svg_inputs?: ReadonlyArray<Step5JessrsdSvgInput>;
}

export interface Step5TextArtifact {
  filename: string;
  media_type: string;
  content: string;
  bytes: number;
  sha256: string;
  canonicalization: 'RFC8785' | 'UTF8_NORMALIZED';
}

export interface Step5ZipBinaryArtifact {
  filename: string;
  media_type: 'application/zip';
  bytes: Uint8Array;
  byte_length: number;
  sha256: string;
  dos_date: number;
  dos_time: number;
  entry_paths: ReadonlyArray<string>;
}

export interface Step5GeneratedBundle {
  ok: true;
  package_id: string;
  version: string;
  fixed_snapshot_utc: string;
  canonical_tools: ReadonlyArray<CanonicalMcpToolName>;
  credentials_embedded: false;
  customer_controlled_credentials: true;
  customer_controlled_install: true;
  canonical_writes: 0;
  verified_fact_stripped: boolean;
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  veritas_is_source_identity: false;
  native_registration_status: 'NOT_ESTABLISHED';
  digital_twin_can_sign: false;
  gate_e3: 'DEFERRED_NEO4J_MCP_NODE';
  call_for_tools_json: Step5TextArtifact;
  skills_md: Step5TextArtifact;
  manifest_json: Step5TextArtifact;
  zip_binary: Step5ZipBinaryArtifact;
  holds: {
    instruction_parity: 'HOLD';
    mcp_acceptance: 'HOLD';
    native_registration: 'NOT_ESTABLISHED';
    release: 'HOLD';
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE';
  };
}

// Fail-closed secret-leakage patterns (prevent accidental embedding of any credential in bundle)
const SECRET_LEAKAGE_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'GOOGLE_API_KEY', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/ },
  { label: 'OPENAI_API_KEY', regex: /\bsk-(?:proj-)?[0-9A-Za-z_-]{20,}\b/ },
  { label: 'GITHUB_PAT', regex: /\b(?:ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,})\b/ },
  { label: 'AWS_ACCESS_KEY', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'PRIVATE_KEY_PEM', regex: /-----BEGIN [A-Z ]+ PRIVATE KEY-----/ },
  { label: 'BEARER_CREDENTIAL', regex: /\bBearer\s+[0-9A-Za-z._-]{24,}\b/ },
];

export function scanForEmbeddedSecrets(text: string): { ok: true } | { ok: false; matched: string } {
  for (const pat of SECRET_LEAKAGE_PATTERNS) {
    if (pat.regex.test(text)) {
      return { ok: false, matched: pat.label };
    }
  }
  return { ok: true };
}

function buildCanonicalFiveToolDescriptors() {
  return [
    {
      name: 'graph_read' as const,
      title: 'Read-Only Corpus, Graph Snapshot & Staged Context Query',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      read_only: true,
      canonical_writes: 0,
      permission_scope: 'bundle_snapshot:read_only',
      description:
        'Read-only search and retrieval across fixed-snapshot canonical corpus refs, optional read-only jessrsd_svg inputs, Q&A snapshot, and client-staged local documents with strictly separated provenance buckets. Zero canonical writes; PC-001 fail-closed.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          query: { type: 'string', description: 'Read-only search query string.' },
          scope: {
            type: 'string',
            enum: ['all', 'canonical', 'staged', 'jessrsd_svg', 'qa'],
            description: 'Optional bucket filter (default: all).',
          },
          max_results: {
            type: 'integer',
            minimum: 1,
            maximum: 25,
            description: 'Maximum results per provenance bucket (default: 5).',
          },
        },
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    {
      name: 'provenance_verify' as const,
      title: 'Verify Bundle SHA-256 Digests, RFC 8785 & Provenance Triad',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      read_only: true,
      canonical_writes: 0,
      permission_scope: 'bundle_snapshot:read_only',
      description:
        'Verifies SHA-256 integrity of bundled files against manifest.json, checks staged/canonical provenance triads, enforces Veritas native MCP non-source-identity (UNVERIFIED, not simulated), and flags caller-supplied VERIFIED_FACT.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          entry_path: {
            type: 'string',
            description: 'Optional bundle-relative path (e.g., call-for-tools.json) to verify SHA-256.',
          },
          source_id: { type: 'string', description: 'Optional source_id to check against Veritas non-identity guard.' },
          source_locator: {
            type: 'string',
            description: 'Optional source_locator to check against Veritas non-identity guard.',
          },
        },
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    {
      name: 'pc001_audit' as const,
      title: 'PC-001 Fail-Closed Causal Predicate Audit',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      read_only: true,
      canonical_writes: 0,
      permission_scope: 'bundle_snapshot:read_only',
      description:
        'Scans arbitrary text for prohibited causal predicates (CONTROLS, DIRECTS, OWNS, FINANCES, EXECUTES_C2, AUTHORIZES_C2, OPERATES_INFRASTRUCTURE). Fails closed with quarantined=true; never downgrades to RELATED_TO.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'Text payload to scan under PC-001.' },
        },
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    {
      name: 'propose_change' as const,
      title: 'Stage Non-Canonical Change Proposal Below Boundary (In-Memory Only)',
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'STAGED_WRITE',
      read_only: false,
      canonical_writes: 0,
      permission_scope: 'staged_proposal:ephemeral_memory_only',
      description:
        'Stages a non-canonical proposal strictly below boundary in ephemeral memory with RFC 8785 digest (zero filesystem writes, zero canonical Neo4j/Git writes). Refuses PC-001 predicates fail-closed, strips caller VERIFIED_FACT, and enforces digital twin can_sign=false.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'proposal_body'],
        properties: {
          title: { type: 'string', description: 'Short proposal title.' },
          proposal_body: { type: 'string', description: 'Staged non-canonical proposal content.' },
          target_zone: {
            type: 'string',
            enum: ['BELOW_BOUNDARY_STAGED_LOCAL', 'ABOVE_BOUNDARY_SVG_MCP'],
            description: 'Must be BELOW_BOUNDARY_STAGED_LOCAL (above-boundary writes refused fail-closed).',
          },
          request_signature: {
            type: 'boolean',
            description: 'If true, refused fail-closed because digital twins are never signers.',
          },
        },
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    {
      name: 'commit_proposal' as const,
      title: 'Canonical Commit Gate (Fail-Closed Hold — Deferred Gate E3)',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      read_only: true,
      canonical_writes: 0,
      permission_scope: 'canonical_write:PROHIBITED_HOLD',
      description:
        'Fail-closed governance gate for canonical Neo4j/repository commits. Always returns HOLD in this local bundle: canonical mutation requires Human Supervisor (Jesse A. Marshall) explicit exact-payload approval and the deferred Gate E3 Neo4j MCP node after functional acceptance.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['proposal_sha256'],
        properties: {
          proposal_sha256: { type: 'string', description: 'RFC 8785 SHA-256 of staged proposal.' },
          human_exact_payload_approval_id: {
            type: 'string',
            description: 'External approval reference (not executable in local bundle).',
          },
        },
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
  ];
}

function buildExecutableMcpServerSource(): string {
  // Self-contained pure Node.js ESM (>=18) MCP JSON-RPC 2.0 stdio server.
  // Zero external npm dependencies, zero filesystem writes, zero network egress,
  // zero embedded credentials, exact 5 canonical tools only.
  return `#!/usr/bin/env node
// MuseIntelligence Veritas Local MCP Server (Step 5 Clean-Room Executable)
// Transport: MCP JSON-RPC 2.0 over stdio (newline-delimited JSON)
// Governance: 5 canonical tools ONLY | PC-001 fail-closed | zero canonical writes |
// zero filesystem writes | zero network egress | zero embedded credentials |
// Veritas native MCP UNVERIFIED (not source identity) | digital twin can_sign=false |
// Gate E3 deferred Neo4j MCP architectural node (not an active general authorization gate).

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const BUNDLE_DIR = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.join(BUNDLE_DIR, 'manifest.json');
const BUNDLE_DATA_PATH = path.join(BUNDLE_DIR, 'bundle-data.json');
const CALL_FOR_TOOLS_PATH = path.join(BUNDLE_DIR, 'call-for-tools.json');

const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const BUNDLE_DATA = JSON.parse(fs.readFileSync(BUNDLE_DATA_PATH, 'utf8'));
const CALL_FOR_TOOLS = JSON.parse(fs.readFileSync(CALL_FOR_TOOLS_PATH, 'utf8'));

const PROTOCOL_VERSION = '2024-11-05';
const PROHIBITED_CAUSAL_PREDICATES = [
  'CONTROLS',
  'DIRECTS',
  'OWNS',
  'FINANCES',
  ['EXECUTES', 'C2'].join('_'),
  ['AUTHORIZES', 'C2'].join('_'),
  ['OPERATES', 'INFRASTRUCTURE'].join('_'),
];
const VERITAS_AS_IDENTITY_REGEX = /^(veritas[-_:/]|mcp:\\/\\/veritas\\b|veritas_native_mcp\\b)/i;

// Ephemeral in-memory staged proposals only (zero disk writes, zero canonical writes)
const stagedProposalsMemory = [];

function sha256Utf8(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function canonicalizeRfc8785(value) {
  if (value === null) return 'null';
  const t = typeof value;
  if (t === 'boolean') return value ? 'true' : 'false';
  if (t === 'number') {
    if (!Number.isFinite(value)) throw new Error('REFUSED_NON_FINITE_NUMBER');
    return Object.is(value, -0) ? '0' : JSON.stringify(value);
  }
  if (t === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalizeRfc8785(item === undefined ? null : item)).join(',') + ']';
  }
  if (t === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return (
      '{' +
      keys.map((k) => JSON.stringify(k) + ':' + canonicalizeRfc8785(value[k])).join(',') +
      '}'
    );
  }
  throw new Error('UNSUPPORTED_JSON_VALUE');
}

function scanPc001(text) {
  const src = String(text || '');
  const found = [];
  for (const pred of PROHIBITED_CAUSAL_PREDICATES) {
    const re = new RegExp('\\\\b' + pred + '\\\\b', 'i');
    if (re.test(src)) found.push(pred);
  }
  if (found.length > 0) {
    return {
      ok: false,
      quarantined: true,
      reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      prohibited_predicates: found,
      message: 'PC-001 fail-closed rejection: prohibited causal predicate(s) detected (' + found.join(', ') + '). Never downgraded to RELATED_TO.',
    };
  }
  return { ok: true, quarantined: false, reason_code: null, prohibited_predicates: [] };
}

function stripVerifiedFact(text) {
  const src = String(text || '');
  let count = 0;
  const cleaned = src.replace(/\\bVERIFIED_FACT\\b/g, () => {
    count += 1;
    return '[STRIPPED_CALLER_VERIFIED_FACT]';
  });
  return { cleaned, stripped: count > 0, count };
}

function checkCustomerRuntimeAuth(params) {
  // Customer-controlled credential policy: zero credentials embedded in bundle.
  // If customer supplies MUSE_MCP_AUTH_TOKEN in runtime env, require timing-safe match.
  const expected = (process.env.MUSE_MCP_AUTH_TOKEN || '').trim();
  if (!expected) return { ok: true };
  const supplied = String(
    params?._meta?.auth_token || params?.arguments?._auth_token || ''
  ).trim();
  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason_code: 'UNAUTHORIZED_CUSTOMER_TOKEN' };
  }
  return { ok: true };
}

function toolJsonResult(payload, isError = false) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    isError,
  };
}

function handleGraphRead(args) {
  const query = typeof args?.query === 'string' ? args.query.trim() : '';
  const scope = typeof args?.scope === 'string' ? args.scope : 'all';
  const maxResults =
    typeof args?.max_results === 'number' && Number.isFinite(args.max_results)
      ? Math.max(1, Math.min(25, Math.floor(args.max_results)))
      : 5;

  const pc001 = scanPc001(query);
  if (!pc001.ok) {
    return toolJsonResult(
      {
        status: 'HOLD',
        ...pc001,
        canonical_writes: 0,
        filesystem_writes: 0,
      },
      true
    );
  }

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((t) => t.length >= 2);
  const matches = (haystack) => {
    if (tokens.length === 0) return true;
    const lower = String(haystack || '').toLowerCase();
    return tokens.some((tok) => lower.includes(tok));
  };

  const canonicalHits =
    scope === 'all' || scope === 'canonical'
      ? (BUNDLE_DATA.canonical_refs || [])
          .filter((r) => matches([r.id, r.title, r.path, r.excerpt].join(' ')))
          .slice(0, maxResults)
      : [];

  const stagedHits =
    scope === 'all' || scope === 'staged'
      ? (BUNDLE_DATA.staged_files || [])
          .filter((s) => matches([s.filename, s.source_id, s.content].join(' ')))
          .slice(0, maxResults)
      : [];

  const svgHits =
    scope === 'all' || scope === 'jessrsd_svg'
      ? (BUNDLE_DATA.jessrsd_svg_inputs || [])
          .filter((v) => matches([v.path, v.source_id, v.content].join(' ')))
          .slice(0, maxResults)
      : [];

  const qaHits =
    scope === 'all' || scope === 'qa'
      ? (BUNDLE_DATA.qa_history || [])
          .filter((q) => matches([q.id, q.role, q.summary].join(' ')))
          .slice(0, maxResults)
      : [];

  return toolJsonResult({
    status: 'PASS',
    tool: 'graph_read',
    fixed_snapshot_utc: BUNDLE_DATA.fixed_snapshot_utc,
    canonical_writes: 0,
    filesystem_writes: 0,
    veritas_native_mcp_status: 'UNVERIFIED',
    veritas_is_source_identity: false,
    digital_twin_can_sign: false,
    provenance_buckets: {
      canonical_hits: {
        provenance_label: 'CANONICAL / SOURCE_REPORTED',
        count: canonicalHits.length,
        items: canonicalHits,
      },
      staged_hits: {
        provenance_label: 'STAGED_LOCAL / NON_CANONICAL',
        epistemic_tag: 'STAGED_UNVERIFIED',
        count: stagedHits.length,
        items: stagedHits,
      },
      jessrsd_svg_hits: {
        provenance_label: 'SVG_MCP_READ_ONLY / CANONICAL_READ_SNAPSHOT',
        count: svgHits.length,
        items: svgHits,
      },
      qa_hits: {
        provenance_label: 'GENERATED_ANALYSIS / NON_CANONICAL',
        count: qaHits.length,
        items: qaHits,
      },
    },
  });
}

function handleProvenanceVerify(args) {
  const sourceId = typeof args?.source_id === 'string' ? args.source_id.trim() : '';
  const sourceLocator = typeof args?.source_locator === 'string' ? args.source_locator.trim() : '';

  const pc001 = scanPc001(sourceId + '\\n' + sourceLocator + '\\n' + String(args?.entry_path || ''));
  if (!pc001.ok) {
    return toolJsonResult({ status: 'HOLD', ...pc001, canonical_writes: 0 }, true);
  }

  if (VERITAS_AS_IDENTITY_REGEX.test(sourceId) || VERITAS_AS_IDENTITY_REGEX.test(sourceLocator)) {
    return toolJsonResult(
      {
        status: 'HOLD',
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        veritas_native_mcp_status: 'UNVERIFIED',
        veritas_is_source_identity: false,
        simulated: false,
        canonical_writes: 0,
        message:
          'Fail-closed refusal: Veritas native MCP is NOT source identity and remains UNVERIFIED (not simulated).',
      },
      true
    );
  }

  const entryPath = typeof args?.entry_path === 'string' ? args.entry_path.trim() : '';
  const entries = Array.isArray(MANIFEST.entries) ? MANIFEST.entries : [];
  const targets = entryPath ? entries.filter((e) => e.entry_path === entryPath) : entries;

  if (entryPath && targets.length === 0) {
    return toolJsonResult(
      {
        status: 'HOLD',
        reason_code: 'ENTRY_NOT_IN_MANIFEST',
        entry_path: entryPath,
        canonical_writes: 0,
      },
      true
    );
  }

  const verified = [];
  let allMatch = true;
  for (const entry of targets) {
    const resolved = path.resolve(BUNDLE_DIR, entry.entry_path);
    if (!resolved.startsWith(BUNDLE_DIR + path.sep)) {
      return toolJsonResult(
        { status: 'HOLD', reason_code: 'REFUSED_PATH_TRAVERSAL', canonical_writes: 0 },
        true
      );
    }
    const diskBytes = fs.readFileSync(resolved);
    const actualSha = sha256Buffer(diskBytes);
    const match = actualSha === entry.sha256;
    if (!match) allMatch = false;
    verified.push({
      entry_path: entry.entry_path,
      expected_sha256: entry.sha256,
      actual_sha256: actualSha,
      bytes: diskBytes.byteLength,
      digest_match: match,
      provenance_label: entry.provenance_label,
    });
  }

  return toolJsonResult(
    {
      status: allMatch ? 'PASS' : 'HOLD',
      tool: 'provenance_verify',
      all_digests_verified: allMatch,
      veritas_native_mcp_status: 'UNVERIFIED',
      veritas_is_source_identity: false,
      simulated: false,
      canonical_writes: 0,
      filesystem_writes: 0,
      verified_entries: verified,
    },
    !allMatch
  );
}

function handlePc001Audit(args) {
  const text = typeof args?.text === 'string' ? args.text : '';
  const res = scanPc001(text);
  const vf = stripVerifiedFact(text);
  return toolJsonResult(
    {
      status: res.ok ? 'PASS' : 'HOLD',
      tool: 'pc001_audit',
      ...res,
      verified_fact_detected: vf.stripped,
      verified_fact_count: vf.count,
      canonical_writes: 0,
    },
    !res.ok
  );
}

function handleProposeChange(args) {
  const title = typeof args?.title === 'string' ? args.title.trim() : '';
  const body = typeof args?.proposal_body === 'string' ? args.proposal_body.trim() : '';
  const targetZone =
    typeof args?.target_zone === 'string' ? args.target_zone : 'BELOW_BOUNDARY_STAGED_LOCAL';

  if (args?.request_signature === true) {
    return toolJsonResult(
      {
        status: 'HOLD',
        reason_code: 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED',
        can_sign: false,
        quarantined: true,
        canonical_writes: 0,
        message: 'Digital twins are preflight shadows only and never signers (can_sign=false).',
      },
      true
    );
  }

  const pc001 = scanPc001(title + '\\n' + body);
  if (!pc001.ok) {
    return toolJsonResult({ status: 'HOLD', ...pc001, canonical_writes: 0 }, true);
  }

  if (targetZone !== 'BELOW_BOUNDARY_STAGED_LOCAL') {
    return toolJsonResult(
      {
        status: 'HOLD',
        reason_code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        canonical_writes: 0,
        message: 'Above-boundary SVG MCP is strictly READ-only; propose_change stages below boundary only.',
      },
      true
    );
  }

  if (!title || !body) {
    return toolJsonResult(
      { status: 'HOLD', reason_code: 'INVALID_PROPOSAL_INPUT', canonical_writes: 0 },
      true
    );
  }

  const titleClean = stripVerifiedFact(title);
  const bodyClean = stripVerifiedFact(body);
  const proposalObj = {
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    canonical: false,
    can_sign: false,
    fixed_snapshot_utc: BUNDLE_DATA.fixed_snapshot_utc,
    proposal_body: bodyClean.cleaned,
    staging_label: 'STAGED_LOCAL / NON_CANONICAL',
    title: titleClean.cleaned,
  };
  const canonicalJson = canonicalizeRfc8785(proposalObj);
  const proposalSha = sha256Utf8(canonicalJson);
  stagedProposalsMemory.push({ proposal_sha256: proposalSha, ...proposalObj });

  return toolJsonResult({
    status: 'STAGED_ONLY',
    tool: 'propose_change',
    staged_only: true,
    ephemeral_memory_only: true,
    filesystem_writes: 0,
    canonical_writes: 0,
    can_sign: false,
    verified_fact_stripped: titleClean.stripped || bodyClean.stripped,
    proposal_sha256: proposalSha,
    canonicalization: 'RFC8785',
    provenance_label: 'STAGED_LOCAL / NON_CANONICAL',
    epistemic_tag: 'STAGED_UNVERIFIED',
  });
}

function handleCommitProposal(args) {
  const proposalSha = typeof args?.proposal_sha256 === 'string' ? args.proposal_sha256.trim() : '';
  return toolJsonResult(
    {
      status: 'HOLD',
      tool: 'commit_proposal',
      reason_code: 'REFUSED_CANONICAL_WRITE_REQUIRES_EXPLICIT_APPROVAL_AND_GATE_E3',
      proposal_sha256: proposalSha || null,
      canonical_writes: 0,
      filesystem_writes: 0,
      digital_twin_can_sign: false,
      gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
      message:
        'Fail-closed HOLD: canonical Neo4j/repository mutation requires Human Supervisor (Jesse A. Marshall) explicit exact-payload approval and the deferred Gate E3 Neo4j MCP node after functional acceptance.',
    },
    true
  );
}

function sendJsonRpc(obj) {
  process.stdout.write(JSON.stringify(obj) + '\\n');
}

function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
    if (msg && msg.id !== undefined) {
      sendJsonRpc({
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
      });
    }
    return;
  }

  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  if (method === 'notifications/initialized') {
    return;
  }

  if (method === 'ping') {
    if (!isNotification) sendJsonRpc({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'initialize') {
    if (!isNotification) {
      sendJsonRpc({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: MANIFEST.package_id,
            version: MANIFEST.version,
          },
          _meta: {
            fixed_snapshot_utc: MANIFEST.fixed_snapshot_utc,
            credentials_embedded: false,
            customer_controlled_credentials: true,
            veritas_native_mcp_status: 'UNVERIFIED',
            veritas_is_source_identity: false,
            native_registration: 'NOT_ESTABLISHED',
            digital_twin_can_sign: false,
            canonical_writes: 0,
            gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
          },
        },
      });
    }
    return;
  }

  if (method === 'tools/list') {
    const tools = (CALL_FOR_TOOLS.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: t.annotations,
    }));
    if (!isNotification) sendJsonRpc({ jsonrpc: '2.0', id, result: { tools } });
    return;
  }

  if (method === 'tools/call') {
    const auth = checkCustomerRuntimeAuth(params);
    if (!auth.ok) {
      if (!isNotification) {
        sendJsonRpc({
          jsonrpc: '2.0',
          id,
          result: toolJsonResult(
            {
              status: 'HOLD',
              reason_code: auth.reason_code,
              canonical_writes: 0,
            },
            true
          ),
        });
      }
      return;
    }

    const toolName = params?.name;
    const args = params?.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    let result;
    switch (toolName) {
      case 'graph_read':
        result = handleGraphRead(args);
        break;
      case 'provenance_verify':
        result = handleProvenanceVerify(args);
        break;
      case 'pc001_audit':
        result = handlePc001Audit(args);
        break;
      case 'propose_change':
        result = handleProposeChange(args);
        break;
      case 'commit_proposal':
        result = handleCommitProposal(args);
        break;
      default:
        if (!isNotification) {
          sendJsonRpc({
            jsonrpc: '2.0',
            id,
            error: {
              code: -32601,
              message: 'Unknown tool (only the 5 canonical MCP tools are permitted): ' + String(toolName),
            },
          });
        }
        return;
    }
    if (!isNotification) sendJsonRpc({ jsonrpc: '2.0', id, result });
    return;
  }

  if (!isNotification) {
    sendJsonRpc({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: 'Method not found: ' + String(method) },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const msg = JSON.parse(trimmed);
    handleMessage(msg);
  } catch {
    sendJsonRpc({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error: invalid JSON-RPC payload' },
    });
  }
});
`;
}

function buildSkillsMdContent(params: {
  packageId: string;
  version: string;
  fixedSnapshotUtc: string;
  callForToolsSha256: string;
  bundleDataSha256: string;
  canonicalCount: number;
  stagedCount: number;
  svgCount: number;
  qaCount: number;
}): string {
  const lines = [
    `# ${params.packageId} — skills.md`,
    '',
    `- **output_label:** ${GENERATED_OUTPUT_LABEL}`,
    `- **version:** ${params.version}`,
    `- **fixed_snapshot_utc:** ${params.fixedSnapshotUtc}`,
    `- **canonicalization:** RFC8785`,
    `- **call_for_tools_sha256:** ${params.callForToolsSha256}`,
    `- **bundle_data_sha256:** ${params.bundleDataSha256}`,
    `- **snapshot_counts:** canonical_refs=${params.canonicalCount}, staged_files=${params.stagedCount}, jessrsd_svg_inputs=${params.svgCount}, qa_history=${params.qaCount}`,
    `- **credentials_embedded:** false (customer supplies credentials strictly at install/runtime)`,
    `- **customer_control:** selection, installation, credentials, and deployment are 100% customer-controlled`,
    `- **least_permissions:** \`bundle_snapshot:read_only\`, \`mcp_stdio:jsonrpc_2_0\`, \`filesystem_writes:NONE\`, \`network_egress:NONE\``,
    `- **veritas_native_mcp_status:** ${VERITAS_NATIVE_MCP_STATUS} (NOT source identity; NOT simulated; native ChatGPT registration NOT ESTABLISHED)`,
    `- **digital_twin_policy:** PREFLIGHT_SHADOW only (\`can_sign=false\`; never signers)`,
    `- **pc001_policy:** FAIL-CLOSED (never downgrade prohibited causal predicates to \`RELATED_TO\`)`,
    `- **gate_e3:** DEFERRED_NEO4J_MCP_NODE (not an active general authorization gate; deferred Neo4j MCP architectural node for Cloudflare/isolated deployment after functional acceptance, AEQ-PLUG-20261222-002 §2)`,
    '',
    '## Canonical MCP Tools (Exact 5 Tools Only)',
    '',
    '1. **`graph_read`** (`ABOVE_BOUNDARY_SVG_MCP` · `READ`) — Read-only search over bundled canonical corpus refs (`CANONICAL / SOURCE_REPORTED`), staged local docs (`STAGED_LOCAL / NON_CANONICAL / STAGED_UNVERIFIED`), optional read-only `jessrsd_svg` inputs (`SVG_MCP_READ_ONLY`), and Q&A snapshot. Zero canonical writes; PC-001 fail-closed.',
    '2. **`provenance_verify`** (`ABOVE_BOUNDARY_SVG_MCP` · `READ`) — Verifies SHA-256 digests against `manifest.json`, checks provenance triads, rejects Veritas native MCP claimed as source identity (`UNVERIFIED`, not simulated).',
    '3. **`pc001_audit`** (`ABOVE_BOUNDARY_SVG_MCP` · `READ`) — Scans arbitrary text for prohibited causal predicates (`CONTROLS`, `DIRECTS`, `OWNS`, `FINANCES`, `EXECUTES_C2`, `AUTHORIZES_C2`, `OPERATES_INFRASTRUCTURE`) fail-closed (`quarantined=true`).',
    '4. **`propose_change`** (`BELOW_BOUNDARY_STAGED_LOCAL` · `STAGED_WRITE`) — Stages non-canonical proposal in ephemeral memory only (RFC 8785 digest, `canonical_writes=0`, `filesystem_writes=0`, `can_sign=false`).',
    '5. **`commit_proposal`** (`ABOVE_BOUNDARY_SVG_MCP` · `HOLD`) — Always refuses canonical writes fail-closed in this local bundle; requires Human Supervisor (Jesse A. Marshall) explicit exact-payload approval and deferred Gate E3 Neo4j MCP node.',
    '',
    '## Customer-Controlled Install & Runtime',
    '',
    '```bash',
    '# 1. Unzip into an isolated clean directory (zero npm install required; Node.js >= 18)',
    'unzip <bundle>.zip -d ./muse-mcp-cleanroom',
    'cd ./muse-mcp-cleanroom',
    '# 2. Optional: supply your own runtime token via environment variable (never stored in bundle)',
    '# export MUSE_MCP_AUTH_TOKEN="<customer-supplied-runtime-token>"',
    '# 3. Cold-start MCP JSON-RPC 2.0 server over stdio',
    'node mcp-server.mjs',
    '```',
    '',
  ];
  return lines.join('\n');
}

function buildReadmeContent(packageId: string, version: string, fixedSnapshotUtc: string): string {
  return [
    `# ${packageId} (${version})`,
    '',
    `Fixed Snapshot UTC: \`${fixedSnapshotUtc}\``,
    '',
    '## Customer-Controlled Credentials, Permissions & Install',
    '- **Zero secrets embedded:** No API keys, OAuth tokens, or passwords are included in this archive.',
    '- **Optional runtime auth:** If desired, set `MUSE_MCP_AUTH_TOKEN` in your local runtime environment before launching `node mcp-server.mjs`.',
    '- **Least permissions:** Reads only its own extracted bundle directory; performs zero filesystem writes, zero network egress, and zero canonical Neo4j/Git writes.',
    '- **Holds:** Native ChatGPT registration is `NOT_ESTABLISHED`. Veritas native MCP is `UNVERIFIED` and is NOT source identity. Digital twins are preflight shadows only (`can_sign=false`). Gate E3 is the deferred Neo4j MCP architectural node integrated only after functional acceptance.',
    '',
    '## Quick Start (Cold Start over MCP stdio)',
    '```bash',
    'node mcp-server.mjs',
    '```',
    '',
  ].join('\n');
}

/**
 * Step 5 executable generator: transforms prompt + Q&A + staged + optional read-only jessrsd_svg
 * inputs into deterministic `call-for-tools.json`, `skills.md`, and executable MCP `.zip` binary.
 */
export async function generateStep5McpBundle(
  input: Step5BundleInput
): Promise<Step5GeneratedBundle | Step5BundleFailure> {
  if (!input || typeof input.fixed_snapshot_utc !== 'string' || !input.fixed_snapshot_utc.trim()) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_BUNDLE_INPUT',
      quarantined: false,
      message: 'fixed_snapshot_utc is required for deterministic Step 5 bundle generation.',
    };
  }
  const fixedUtc = input.fixed_snapshot_utc.trim();
  if (Number.isNaN(new Date(fixedUtc).getTime())) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_BUNDLE_INPUT',
      quarantined: false,
      message: `Invalid fixed_snapshot_utc: "${fixedUtc}".`,
    };
  }

  const packageId = (input.package_id || 'museintelligence-veritas-mcp')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '-');
  const version = (input.version || '0.5.0-staged').trim().replace(/[^A-Za-z0-9._-]/g, '-');
  const rawPrompt = typeof input.prompt === 'string' ? input.prompt.trim() : '';
  if (!rawPrompt) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_BUNDLE_INPUT',
      quarantined: false,
      message: 'Non-empty prompt is required to generate the Step 5 MCP bundle.',
    };
  }

  const qaList = Array.isArray(input.qa_history) ? input.qa_history : [];
  const canonicalList = Array.isArray(input.canonical_refs) ? input.canonical_refs : [];
  const stagedList = Array.isArray(input.staged_files) ? input.staged_files : [];
  const svgList = Array.isArray(input.jessrsd_svg_inputs) ? input.jessrsd_svg_inputs : [];

  // 1. Fail-closed secret-leakage scan across ALL inputs BEFORE bundling
  const allRawText = [
    packageId,
    version,
    rawPrompt,
    ...qaList.map((q) => `${q.id}\n${q.summary}`),
    ...canonicalList.map((c) => `${c.id}\n${c.title}\n${c.path}\n${c.excerpt}`),
    ...stagedList.map((s) => `${s.filename}\n${s.source_id}\n${s.source_locator}\n${s.content}`),
    ...svgList.map((v) => `${v.path}\n${v.source_id}\n${v.source_locator}\n${v.content}`),
  ].join('\n');

  const secretCheck = scanForEmbeddedSecrets(allRawText);
  if (!secretCheck.ok) {
    return {
      ok: false,
      reason_code: 'REFUSED_SECRET_IN_BUNDLE_INPUT',
      quarantined: true,
      message: `Fail-closed refusal: potential secret (${secretCheck.matched}) detected in bundle input. Zero credentials may be embedded in generated artifacts or ZIP archives.`,
    };
  }

  // 2. Fail-closed PC-001 causal predicate scan across ALL inputs BEFORE bundling
  const pc001 = scanRawTextPC001(allRawText);
  if (!pc001.ok) {
    return {
      ok: false,
      reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      quarantined: true,
      message: pc001.message || 'PC-001 fail-closed rejection during Step 5 bundle generation.',
    };
  }

  // 3. Enforce SVG MCP READ-only above boundary + Veritas non-source-identity on all refs
  for (const c of canonicalList) {
    const vg = assertNotVeritasSourceIdentity({
      source_id: c.sourceId || c.id,
      source_locator: c.path,
    });
    if (!vg.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: vg.message,
      };
    }
  }

  for (const s of stagedList) {
    const vg = assertNotVeritasSourceIdentity({
      source_id: s.source_id,
      source_locator: s.source_locator,
    });
    if (!vg.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: vg.message,
      };
    }
  }

  for (const v of svgList) {
    const boundary = enforceBoundaryOperation({
      zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: v.operation || 'READ',
      target: `jessrsd_svg:${v.path}`,
    });
    if (!boundary.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        message: boundary.message,
      };
    }
    const vg = assertNotVeritasSourceIdentity({
      source_id: v.source_id,
      source_locator: v.source_locator,
    });
    if (!vg.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: vg.message,
      };
    }
  }

  // 4. Strip caller-supplied VERIFIED_FACT across all text fields & sort deterministically
  let anyVfStripped = false;
  const cleanText = (txt: string): string => {
    const res = stripCallerVerifiedFact(txt);
    if (res.stripped) anyVfStripped = true;
    return res.cleaned;
  };

  const sanitizedPrompt = cleanText(rawPrompt);

  const sanitizedQa = qaList
    .map((q) => ({
      id: q.id.trim(),
      role: q.role,
      summary: cleanText(q.summary),
      utc_timestamp: q.utc_timestamp.trim(),
      receipt_sha256: q.receipt_sha256 ? q.receipt_sha256.trim().toLowerCase() : null,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const sanitizedCanonical = canonicalList
    .map((c) => ({
      id: c.id.trim(),
      title: cleanText(c.title),
      repoFullName: c.repoFullName.trim(),
      commitSha: c.commitSha.trim(),
      path: c.path.trim(),
      sourceId: c.sourceId ? c.sourceId.trim() : null,
      excerpt: cleanText(c.excerpt),
      provenance_label: CANONICAL_PROVENANCE_LABEL,
      epistemic_tag: 'SOURCE_REPORTED',
      canonical: true,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const sanitizedStaged = stagedList
    .map((s) => ({
      id: s.id.trim(),
      filename: s.filename.trim(),
      sha256: s.sha256.trim().toLowerCase(),
      stagedAt: s.stagedAt.trim(),
      source_id: cleanText(s.source_id.trim()),
      source_locator: s.source_locator.trim(),
      bytes: s.bytes,
      content: cleanText(s.content),
      provenance_label: STAGED_LOCAL_LABEL,
      epistemic_tag: STAGED_EPISTEMIC_TAG,
      canonical: false,
    }))
    .sort((a, b) => (a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : a.filename.localeCompare(b.filename)));

  const sanitizedSvg = svgList
    .map((v) => ({
      path: v.path.trim(),
      commit_sha: v.commit_sha.trim(),
      source_id: v.source_id.trim(),
      source_locator: v.source_locator.trim(),
      retrieval_timestamp: v.retrieval_timestamp.trim(),
      content: cleanText(v.content),
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      provenance_label: SVG_MCP_READ_ONLY_LABEL,
      epistemic_tag: 'SOURCE_REPORTED',
      canonical: true,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  // 5. Build deterministic RFC 8785 bundle-data.json & call-for-tools.json
  const customerControlContract = {
    credentials_embedded: false,
    customer_controlled_credentials: true,
    customer_controlled_selection: true,
    customer_controlled_install: true,
    customer_controlled_deployment: true,
    credentials_supplied_at: 'customer_install_or_runtime_env_only',
    optional_runtime_env_vars: ['MUSE_MCP_AUTH_TOKEN'],
    least_permissions: ['bundle_snapshot:read_only', 'mcp_stdio:jsonrpc_2_0'],
    filesystem_writes: 'NONE',
    network_egress: 'NONE',
    canonical_writes: 0,
  };

  const holdsObj = {
    instruction_parity: 'HOLD' as const,
    mcp_acceptance: 'HOLD' as const,
    native_registration: 'NOT_ESTABLISHED' as const,
    release: 'HOLD' as const,
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE' as const,
  };

  const bundleDataObj = {
    schema: 'museintelligence.mcp-bundle-data.v1',
    canonicalization: 'RFC8785',
    package_id: packageId,
    version,
    fixed_snapshot_utc: fixedUtc,
    prompt: sanitizedPrompt,
    prompt_provenance_label: GENERATED_OUTPUT_LABEL,
    verified_fact_stripped: anyVfStripped,
    credentials_embedded: false,
    canonical_writes: 0,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    digital_twin_can_sign: false,
    canonical_refs: sanitizedCanonical,
    staged_files: sanitizedStaged,
    jessrsd_svg_inputs: sanitizedSvg,
    qa_history: sanitizedQa,
  };

  const callForToolsObj = {
    schema: 'museintelligence.call-for-tools.v2',
    canonicalization: 'RFC8785',
    package_id: packageId,
    version,
    fixed_snapshot_utc: fixedUtc,
    output_label: GENERATED_OUTPUT_LABEL,
    canonical: false,
    canonical_writes: 0,
    canonical_tool_count: 5,
    canonical_tool_names: [...CANONICAL_FIVE_MCP_TOOLS],
    customer_control: customerControlContract,
    svg_mcp_above_boundary: 'READ_ONLY',
    staged_local_below_boundary: 'STAGED_WRITE_EPHEMERAL_OR_CLIENT_IDB_ONLY',
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    native_registration: 'NOT_ESTABLISHED',
    digital_twin_can_sign: false,
    pc001_policy: 'FAIL_CLOSED_NO_RELATED_TO_DOWNGRADE',
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
    authoritative_review_sha256: CHATGPT_REVIEW_AUTHORITATIVE_SHA256,
    holds: holdsObj,
    tools: buildCanonicalFiveToolDescriptors(),
  };

  let bundleDataCanonical: string;
  let bundleDataSha: string;
  let callForToolsCanonical: string;
  let callForToolsSha: string;
  try {
    const bHash = await canonicalSha256RFC8785(bundleDataObj);
    bundleDataCanonical = bHash.canonical;
    bundleDataSha = bHash.sha256;

    const cHash = await canonicalSha256RFC8785(callForToolsObj);
    callForToolsCanonical = cHash.canonical;
    callForToolsSha = cHash.sha256;
  } catch (err) {
    return {
      ok: false,
      reason_code:
        err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER'
          ? 'REFUSED_NON_FINITE_NUMBER'
          : 'REFUSED_INVALID_BUNDLE_INPUT',
      quarantined: true,
      message: err instanceof Error ? err.message : 'RFC 8785 canonicalization failed.',
    };
  }

  const encoder = new TextEncoder();

  const skillsContent = buildSkillsMdContent({
    packageId,
    version,
    fixedSnapshotUtc: fixedUtc,
    callForToolsSha256: callForToolsSha,
    bundleDataSha256: bundleDataSha,
    canonicalCount: sanitizedCanonical.length,
    stagedCount: sanitizedStaged.length,
    svgCount: sanitizedSvg.length,
    qaCount: sanitizedQa.length,
  });
  const skillsBytes = encoder.encode(skillsContent);
  const skillsSha = await sha256Hex(skillsBytes);

  const readmeContent = buildReadmeContent(packageId, version, fixedUtc);
  const readmeBytes = encoder.encode(readmeContent);
  const readmeSha = await sha256Hex(readmeBytes);

  const packageJsonObj = {
    name: packageId,
    version,
    private: true,
    type: 'module',
    description:
      'MuseIntelligence Veritas Local MCP Server (5 canonical tools, zero embedded secrets, zero external dependencies).',
    main: 'mcp-server.mjs',
    bin: {
      [packageId]: './mcp-server.mjs',
    },
    scripts: {
      start: 'node mcp-server.mjs',
    },
    engines: {
      node: '>=18.0.0',
    },
  };
  const { canonical: packageJsonCanonical, sha256: packageJsonSha } =
    await canonicalSha256RFC8785(packageJsonObj);
  const packageJsonBytes = encoder.encode(packageJsonCanonical);

  const mcpServerSource = buildExecutableMcpServerSource();
  const mcpServerBytes = encoder.encode(mcpServerSource);
  const mcpServerSha = await sha256Hex(mcpServerBytes);

  const bundleDataBytes = encoder.encode(bundleDataCanonical);
  const callForToolsBytes = encoder.encode(callForToolsCanonical);

  // Double-check generated text payload contains zero secrets before ZIP creation
  const postGenSecretCheck = scanForEmbeddedSecrets(
    [skillsContent, readmeContent, callForToolsCanonical, bundleDataCanonical, mcpServerSource].join('\n')
  );
  if (!postGenSecretCheck.ok) {
    return {
      ok: false,
      reason_code: 'REFUSED_SECRET_IN_BUNDLE_INPUT',
      quarantined: true,
      message: `Fail-closed post-generation secret check triggered (${postGenSecretCheck.matched}).`,
    };
  }

  const manifestEntries = [
    {
      entry_path: 'README.md',
      media_type: 'text/markdown; charset=utf-8',
      bytes: readmeBytes.byteLength,
      sha256: readmeSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
    {
      entry_path: 'bundle-data.json',
      media_type: 'application/json; charset=utf-8',
      bytes: bundleDataBytes.byteLength,
      sha256: bundleDataSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
    {
      entry_path: 'call-for-tools.json',
      media_type: 'application/json; charset=utf-8',
      bytes: callForToolsBytes.byteLength,
      sha256: callForToolsSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
    {
      entry_path: 'mcp-server.mjs',
      media_type: 'text/javascript; charset=utf-8',
      bytes: mcpServerBytes.byteLength,
      sha256: mcpServerSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
    {
      entry_path: 'package.json',
      media_type: 'application/json; charset=utf-8',
      bytes: packageJsonBytes.byteLength,
      sha256: packageJsonSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
    {
      entry_path: 'skills.md',
      media_type: 'text/markdown; charset=utf-8',
      bytes: skillsBytes.byteLength,
      sha256: skillsSha,
      provenance_label: GENERATED_OUTPUT_LABEL,
      canonical: false,
    },
  ].sort((a, b) => (a.entry_path < b.entry_path ? -1 : a.entry_path > b.entry_path ? 1 : 0));

  const zipFilename = `${packageId}-${version}-mcp.zip`;

  const manifestObj = {
    schema: 'museintelligence.mcp-zip-manifest.v2',
    canonicalization: 'RFC8785',
    package_id: packageId,
    version,
    fixed_snapshot_utc: fixedUtc,
    zip_filename: zipFilename,
    zip_binary_emitted: true,
    deterministic_zip_method: 'STORE_0_FIXED_DOS_UTC_LEX_SORTED',
    canonical_tools: [...CANONICAL_FIVE_MCP_TOOLS],
    customer_control: customerControlContract,
    canonical_writes: 0,
    output_label: GENERATED_OUTPUT_LABEL,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    native_registration: 'NOT_ESTABLISHED',
    digital_twin_can_sign: false,
    authoritative_review_sha256: CHATGPT_REVIEW_AUTHORITATIVE_SHA256,
    entries: manifestEntries,
    holds: holdsObj,
  };

  const { canonical: manifestCanonical, sha256: manifestSha } =
    await canonicalSha256RFC8785(manifestObj);
  const manifestBytes = encoder.encode(manifestCanonical);

  const zipRes = buildDeterministicZip(
    [
      { path: 'README.md', data: readmeBytes },
      { path: 'bundle-data.json', data: bundleDataBytes },
      { path: 'call-for-tools.json', data: callForToolsBytes },
      { path: 'manifest.json', data: manifestBytes },
      { path: 'mcp-server.mjs', data: mcpServerBytes, executable: true },
      { path: 'package.json', data: packageJsonBytes },
      { path: 'skills.md', data: skillsBytes },
    ],
    fixedUtc
  );

  const zipSha256 = await sha256Hex(zipRes.bytes);

  return {
    ok: true,
    package_id: packageId,
    version,
    fixed_snapshot_utc: fixedUtc,
    canonical_tools: CANONICAL_FIVE_MCP_TOOLS,
    credentials_embedded: false,
    customer_controlled_credentials: true,
    customer_controlled_install: true,
    canonical_writes: 0,
    verified_fact_stripped: anyVfStripped,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    native_registration_status: 'NOT_ESTABLISHED',
    digital_twin_can_sign: false,
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
    call_for_tools_json: {
      filename: 'call-for-tools.json',
      media_type: 'application/json; charset=utf-8',
      content: callForToolsCanonical,
      bytes: callForToolsBytes.byteLength,
      sha256: callForToolsSha,
      canonicalization: 'RFC8785',
    },
    skills_md: {
      filename: 'skills.md',
      media_type: 'text/markdown; charset=utf-8',
      content: skillsContent,
      bytes: skillsBytes.byteLength,
      sha256: skillsSha,
      canonicalization: 'UTF8_NORMALIZED',
    },
    manifest_json: {
      filename: 'manifest.json',
      media_type: 'application/json; charset=utf-8',
      content: manifestCanonical,
      bytes: manifestBytes.byteLength,
      sha256: manifestSha,
      canonicalization: 'RFC8785',
    },
    zip_binary: {
      filename: zipFilename,
      media_type: 'application/zip',
      bytes: zipRes.bytes,
      byte_length: zipRes.bytes.byteLength,
      sha256: zipSha256,
      dos_date: zipRes.dosDate,
      dos_time: zipRes.dosTime,
      entry_paths: Object.freeze(zipRes.sortedPaths),
    },
    holds: holdsObj,
  };
}
