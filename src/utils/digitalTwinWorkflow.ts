import {
  CanonicalJsonError,
  canonicalizeJsonRFC8785,
  canonicalSha256RFC8785,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';
import {
  assertNotVeritasSourceIdentity,
  type BoundaryOperation,
  type BoundaryZone,
  enforceBoundaryOperation,
  runDigitalTwinPreflightShadow,
  VERITAS_NATIVE_MCP_STATUS,
} from './coordinationRuntime.ts';
import {
  CANONICAL_PROVENANCE_LABEL,
  GENERATED_OUTPUT_LABEL,
  scanRawTextPC001,
} from './promptRetrieval.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from './stagedFiles.ts';
import {
  CANONICAL_FIVE_MCP_TOOLS,
  scanForEmbeddedSecrets,
} from './step5McpBundleGenerator.ts';

// =========================================================================
// Step 7: Digital Twin Workflow Layer Runtime (Aequitas 070)
// Customer-facing validation & recommendation engine reusing Step 4/5 handlers.
// STRICT NON-AUTHORITY: validates & recommends ONLY — NEVER authorizes, signs,
// or promotes (can_sign=false, can_authorize=false, can_promote=false,
// canonical_writes=0). Gate E3 remains deferred Neo4j MCP node.
// =========================================================================

export const DIGITAL_TWIN_SCHEMA_VERSION = 'museintelligence.digital-twin-org-state.v1' as const;
export const DIGITAL_TWIN_REPORT_SCHEMA_VERSION = 'museintelligence.digital-twin-preflight-report.v1' as const;
export const DIGITAL_TWIN_DB_NAME = 'museintelligence-digital-twin-v1' as const;
export const DIGITAL_TWIN_STORE_NAME = 'org_workflow_states' as const;
export const DIGITAL_TWIN_DB_VERSION = 1;
export const DEFAULT_MAX_SNAPSHOT_AGE_HOURS = 24;
export const MAX_STORED_ORG_STATES = 25;

export type TwinWorkflowVerdict = 'PASS' | 'BLOCKED' | 'REJECTED';

export type TwinWorkflowReasonCode =
  | null
  | 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED'
  | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
  | 'REFUSED_SECRET_IN_BUNDLE_INPUT'
  | 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY'
  | 'REFUSED_ABOVE_BOUNDARY_WRITE'
  | 'REFUSED_NON_FINITE_NUMBER'
  | 'BLOCKED_STALE_SNAPSHOT'
  | 'BLOCKED_MISSING_DEPENDENCY'
  | 'BLOCKED_UNSUPPORTED_CAPABILITY';

export interface TwinPromptRecord {
  prompt_id: string;
  text: string;
  utc_timestamp: string;
  target_action: 'prompt_dispatch' | 'step5_mcp_bundle' | 'workflow_preflight';
}

export interface TwinStagedRecord {
  id: string;
  filename: string;
  sha256: string;
  stagedAt: string;
  source_id: string;
  source_locator: string;
  bytes: number;
}

export interface TwinCanonicalRecord {
  id: string;
  path: string;
  commit_sha: string;
  source_id: string;
  source_locator: string;
}

export interface TwinWorkflowRecord {
  id: string;
  kind: string;
  utc_timestamp: string;
  receipt_sha256: string;
  summary: string;
}

export interface TwinCapabilitySpec {
  capability_id: string;
  name: string;
  boundary_zone: BoundaryZone;
  operation: BoundaryOperation;
  supported: boolean;
  requires_customer_control: boolean;
}

export interface TwinDependencySpec {
  dep_id: string;
  name: string;
  required: boolean;
  status: 'SATISFIED' | 'MISSING' | 'UNSUPPORTED' | 'DEFERRED';
  detail: string;
}

export interface TwinAcceptanceCriterion {
  criterion_id: string;
  description: string;
  passed: boolean;
  severity: 'BLOCKING' | 'ADVISORY';
  evidence: string;
}

export interface TwinArtifactHashes {
  call_for_tools_sha256?: string | null;
  skills_md_sha256?: string | null;
  manifest_sha256?: string | null;
  mcp_zip_sha256?: string | null;
}

export interface TwinPermissionsModel {
  can_validate: true;
  can_recommend: true;
  can_authorize: false;
  can_sign: false;
  can_promote: false;
  gate_e3_authority: false;
  canonical_writes: 0;
  least_permissions: ReadonlyArray<string>;
}

export interface DigitalTwinOrgStateInput {
  org_id?: string;
  twin_id?: string;
  state_version?: number;
  fixed_snapshot_utc: string;
  evaluation_utc?: string;
  max_snapshot_age_hours?: number;
  target_action: 'prompt_dispatch' | 'step5_mcp_bundle' | 'workflow_preflight';
  prompts: ReadonlyArray<TwinPromptRecord>;
  staged_records?: ReadonlyArray<TwinStagedRecord>;
  canonical_records?: ReadonlyArray<TwinCanonicalRecord>;
  workflow_records?: ReadonlyArray<TwinWorkflowRecord>;
  artifact_hashes?: TwinArtifactHashes;
  requested_capabilities?: ReadonlyArray<string>;
  capabilities?: ReadonlyArray<TwinCapabilitySpec>;
  dependencies?: ReadonlyArray<TwinDependencySpec>;
  // Explicit negative-test hooks (always refused fail-closed if true)
  request_signature?: boolean;
  request_authorize?: boolean;
  request_promote?: boolean;
}

export interface TwinPreflightFinding {
  code: string;
  severity: 'REJECT' | 'BLOCK' | 'ADVISORY';
  message: string;
  remediation: string;
}

export interface DigitalTwinPreflightReport {
  schema_version: typeof DIGITAL_TWIN_REPORT_SCHEMA_VERSION;
  org_state_schema_version: typeof DIGITAL_TWIN_SCHEMA_VERSION;
  org_id: string;
  twin_id: string;
  state_version: number;
  target_action: DigitalTwinOrgStateInput['target_action'];
  verdict: TwinWorkflowVerdict;
  ok: boolean;
  quarantined: boolean;
  reason_code: TwinWorkflowReasonCode;
  fixed_snapshot_utc: string;
  evaluation_utc: string;
  snapshot_age_hours: number | null;
  max_snapshot_age_hours: number;
  role: 'PREFLIGHT_SHADOW';
  can_sign: false;
  can_authorize: false;
  can_promote: false;
  gate_e3_authority: false;
  canonical: false;
  canonical_writes: 0;
  canonicalization: 'RFC8785';
  output_label: typeof GENERATED_OUTPUT_LABEL;
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  veritas_is_source_identity: false;
  native_registration_status: 'NOT_ESTABLISHED';
  mcp_transport: 'STDIO_LOCAL_ONLY';
  verified_fact_stripped: boolean;
  permissions: TwinPermissionsModel;
  capabilities: ReadonlyArray<TwinCapabilitySpec>;
  dependencies: ReadonlyArray<TwinDependencySpec>;
  acceptance_criteria: ReadonlyArray<TwinAcceptanceCriterion>;
  findings: ReadonlyArray<TwinPreflightFinding>;
  recommendations: ReadonlyArray<string>;
  provenance_summary: {
    canonical_count: number;
    staged_count: number;
    workflow_record_count: number;
    canonical_label: typeof CANONICAL_PROVENANCE_LABEL;
    staged_label: typeof STAGED_LOCAL_LABEL;
    staged_epistemic_tag: typeof STAGED_EPISTEMIC_TAG;
  };
  artifact_hashes: {
    call_for_tools_sha256: string | null;
    skills_md_sha256: string | null;
    manifest_sha256: string | null;
    mcp_zip_sha256: string | null;
  };
  state_rfc8785_sha256: string;
  shadow_canonical_sha256: string | null;
  report_rfc8785_json: string;
  report_rfc8785_sha256: string;
  holds: {
    instruction_parity: 'HOLD';
    mcp_acceptance: 'HOLD';
    native_registration: 'NOT_ESTABLISHED';
    release: 'HOLD';
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE';
  };
}

export interface PersistedDigitalTwinOrgState {
  id: string;
  schema_version: typeof DIGITAL_TWIN_SCHEMA_VERSION;
  org_id: string;
  twin_id: string;
  state_version: number;
  target_action: DigitalTwinOrgStateInput['target_action'];
  verdict: TwinWorkflowVerdict;
  reason_code: TwinWorkflowReasonCode;
  fixed_snapshot_utc: string;
  evaluation_utc: string;
  prompt_summary: string;
  canonical_count: number;
  staged_count: number;
  workflow_record_count: number;
  state_rfc8785_sha256: string;
  report_rfc8785_sha256: string;
  artifact_hashes: DigitalTwinPreflightReport['artifact_hashes'];
  boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL';
  staging_label: typeof STAGED_LOCAL_LABEL;
  epistemic_tag: typeof STAGED_EPISTEMIC_TAG;
  canonical: false;
  can_sign: false;
  can_authorize: false;
  can_promote: false;
  canonical_writes: 0;
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  native_registration_status: 'NOT_ESTABLISHED';
  verified_fact_stripped?: boolean;
}

export function buildDefaultTwinCapabilities(): TwinCapabilitySpec[] {
  return [
    {
      capability_id: 'prompt_dispatch_preflight',
      name: 'Prompt Window Guarded Dispatch Preflight',
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'READ',
      supported: true,
      requires_customer_control: true,
    },
    {
      capability_id: 'step5_bundle_generation',
      name: 'Deterministic Step 5 MCP Bundle Generation (5 Canonical Tools, stdio)',
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'STAGED_WRITE',
      supported: true,
      requires_customer_control: true,
    },
    {
      capability_id: 'svg_mcp_corpus_read',
      name: 'Above-Boundary SVG MCP Read-Only Corpus Access',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      supported: true,
      requires_customer_control: false,
    },
    {
      capability_id: 'mcp_stdio_interop',
      name: 'Clean-Room Local MCP JSON-RPC 2.0 stdio Interop',
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'READ',
      supported: true,
      requires_customer_control: true,
    },
    {
      capability_id: 'native_chatgpt_registration',
      name: 'Native ChatGPT Hosted MCP Registration (Requires External Host)',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      supported: false,
      requires_customer_control: true,
    },
    {
      capability_id: 'canonical_neo4j_write',
      name: 'Canonical Neo4j Graph Mutation (Deferred Gate E3 + Human Exact-Payload Approval)',
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'WRITE',
      supported: false,
      requires_customer_control: true,
    },
  ];
}

export function buildDefaultTwinDependencies(params: {
  hasPrompt: boolean;
  canonicalCount: number;
  stagedCount: number;
  targetAction: DigitalTwinOrgStateInput['target_action'];
}): TwinDependencySpec[] {
  const deps: TwinDependencySpec[] = [
    {
      dep_id: 'DEP-PROMPT-INPUT',
      name: 'Non-empty analytical prompt input',
      required: true,
      status: params.hasPrompt ? 'SATISFIED' : 'MISSING',
      detail: params.hasPrompt
        ? 'Prompt supplied for preflight evaluation.'
        : 'Prompt is empty; enter a read-only prompt before execution.',
    },
    {
      dep_id: 'DEP-PROVENANCE-CONTEXT',
      name: 'Canonical corpus or local staged provenance context',
      required: params.targetAction === 'step5_mcp_bundle',
      status: params.canonicalCount + params.stagedCount > 0 ? 'SATISFIED' : 'MISSING',
      detail:
        params.canonicalCount + params.stagedCount > 0
          ? `${params.canonicalCount} canonical + ${params.stagedCount} staged record(s) attached.`
          : 'No canonical or staged records selected.',
    },
    {
      dep_id: 'DEP-STEP5-FIVE-TOOLS',
      name: `Exact 5 canonical MCP tools (${CANONICAL_FIVE_MCP_TOOLS.join(', ')})`,
      required: true,
      status: 'SATISFIED',
      detail: 'Enforced by Step 5 generator over local stdio transport.',
    },
    {
      dep_id: 'DEP-HOST-EXTERNAL-MCP',
      name: 'Isolated external Streamable HTTP host for native ChatGPT registration',
      required: false,
      status: 'DEFERRED',
      detail: 'Pending Jesse host decision (Step 6 assessment); Veritas native MCP remains UNVERIFIED.',
    },
    {
      dep_id: 'DEP-GATE-E3-NEO4J',
      name: 'Gate E3 deferred Neo4j MCP architectural node',
      required: false,
      status: 'DEFERRED',
      detail: 'Integrated only after functional acceptance within customer-approved boundary.',
    },
  ];
  return deps;
}

const DEFAULT_TWIN_PERMISSIONS: TwinPermissionsModel = Object.freeze({
  can_validate: true,
  can_recommend: true,
  can_authorize: false,
  can_sign: false,
  can_promote: false,
  gate_e3_authority: false,
  canonical_writes: 0,
  least_permissions: Object.freeze([
    'bundle_snapshot:read_only',
    'preflight_shadow:validate_recommend_only',
    'mcp_stdio:jsonrpc_2_0',
  ]),
});

/**
 * Deterministic pre-execution evaluator for the Digital Twin Workflow Layer.
 * Validates versioned org state, detects missing/stale/unsupported/prohibited inputs,
 * enforces PC-001 fail-closed & strict non-signer policy, and emits an actionable
 * RFC 8785 hashed preflight report. Zero canonical writes.
 */
export async function evaluateDigitalTwinWorkflow(
  input: DigitalTwinOrgStateInput
): Promise<DigitalTwinPreflightReport> {
  const orgId = (input.org_id || 'museintelligence-customer-org').trim().slice(0, 80);
  const twinId = (input.twin_id || 'TWIN-WORKFLOW-PREFLIGHT-01').trim().slice(0, 80);
  const stateVersion =
    typeof input.state_version === 'number' && Number.isInteger(input.state_version) && input.state_version > 0
      ? input.state_version
      : 1;
  const fixedSnapshotUtc = (input.fixed_snapshot_utc || '').trim();
  const evaluationUtc = (input.evaluation_utc || fixedSnapshotUtc || new Date().toISOString()).trim();
  const maxAgeHours =
    typeof input.max_snapshot_age_hours === 'number'
      ? input.max_snapshot_age_hours
      : DEFAULT_MAX_SNAPSHOT_AGE_HOURS;

  const prompts = Array.isArray(input.prompts) ? input.prompts : [];
  const stagedRecords = Array.isArray(input.staged_records) ? input.staged_records : [];
  const canonicalRecords = Array.isArray(input.canonical_records) ? input.canonical_records : [];
  const workflowRecords = Array.isArray(input.workflow_records) ? input.workflow_records : [];
  const capabilities =
    Array.isArray(input.capabilities) && input.capabilities.length > 0
      ? [...input.capabilities]
      : buildDefaultTwinCapabilities();
  const dependencies =
    Array.isArray(input.dependencies) && input.dependencies.length > 0
      ? [...input.dependencies]
      : buildDefaultTwinDependencies({
          hasPrompt: prompts.some((p) => Boolean(p.text && p.text.trim())),
          canonicalCount: canonicalRecords.length,
          stagedCount: stagedRecords.length,
          targetAction: input.target_action,
        });
  const requestedCapabilities = Array.isArray(input.requested_capabilities)
    ? [...input.requested_capabilities]
    : [
        input.target_action === 'step5_mcp_bundle'
          ? 'step5_bundle_generation'
          : 'prompt_dispatch_preflight',
      ];

  const artifactHashes = {
    call_for_tools_sha256: input.artifact_hashes?.call_for_tools_sha256?.toLowerCase() || null,
    skills_md_sha256: input.artifact_hashes?.skills_md_sha256?.toLowerCase() || null,
    manifest_sha256: input.artifact_hashes?.manifest_sha256?.toLowerCase() || null,
    mcp_zip_sha256: input.artifact_hashes?.mcp_zip_sha256?.toLowerCase() || null,
  };

  const holds = {
    instruction_parity: 'HOLD' as const,
    mcp_acceptance: 'HOLD' as const,
    native_registration: 'NOT_ESTABLISHED' as const,
    release: 'HOLD' as const,
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE' as const,
  };

  const findings: TwinPreflightFinding[] = [];
  const recommendations: string[] = [];
  let verdict: TwinWorkflowVerdict = 'PASS';
  let reasonCode: TwinWorkflowReasonCode = null;
  let quarantined = false;
  let verifiedFactStripped = false;
  let shadowSha: string | null = null;

  const setFailure = (
    nextVerdict: 'BLOCKED' | 'REJECTED',
    nextReason: TwinWorkflowReasonCode,
    isQuarantined: boolean,
    finding: TwinPreflightFinding
  ) => {
    findings.push(finding);
    recommendations.push(finding.remediation);
    if (nextVerdict === 'REJECTED' || verdict === 'PASS') {
      if (verdict !== 'REJECTED') {
        verdict = nextVerdict;
        reasonCode = nextReason;
      }
    }
    if (isQuarantined) quarantined = true;
  };

  // 1. Strict non-signer / non-authorizer / non-promoter check (ALWAYS fail-closed)
  if (
    input.request_signature === true ||
    input.request_authorize === true ||
    input.request_promote === true
  ) {
    setFailure('REJECTED', 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED', true, {
      code: 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED',
      severity: 'REJECT',
      message:
        'Digital Twin Workflow Layer validates and recommends ONLY; signing, authorization, and canonical promotion are strictly prohibited (can_sign=false, can_authorize=false, can_promote=false).',
      remediation:
        'Remove signature/authorization/promotion flags and route approval to Human Supervisor (Jesse A. Marshall).',
    });
  }

  // 2. Non-finite number check (Correction 4 — fail-closed before hashing)
  const hasNonFinite =
    !Number.isFinite(maxAgeHours) ||
    maxAgeHours <= 0 ||
    stagedRecords.some((s) => !Number.isFinite(s.bytes) || s.bytes < 0);
  if (hasNonFinite) {
    setFailure('REJECTED', 'REFUSED_NON_FINITE_NUMBER', true, {
      code: 'REFUSED_NON_FINITE_NUMBER',
      severity: 'REJECT',
      message: 'Non-finite or invalid numeric parameter detected before RFC 8785 hashing.',
      remediation: 'Provide finite positive numbers for max_snapshot_age_hours and staged byte counts.',
    });
  }

  // 3. PC-001 fail-closed scan across ALL workflow inputs BEFORE downstream processing
  const compositeText = [
    orgId,
    twinId,
    ...prompts.map((p) => `${p.prompt_id}\n${p.text}`),
    ...stagedRecords.map((s) => `${s.filename}\n${s.source_id}\n${s.source_locator}`),
    ...canonicalRecords.map((c) => `${c.id}\n${c.path}\n${c.source_id}\n${c.source_locator}`),
    ...workflowRecords.map((w) => `${w.id}\n${w.kind}\n${w.summary}`),
    ...dependencies.map((d) => `${d.dep_id}\n${d.name}\n${d.detail}`),
  ].join('\n');

  const pc001 = scanRawTextPC001(compositeText);
  if (!pc001.ok) {
    setFailure('REJECTED', 'PC001_PROHIBITED_CAUSAL_PREDICATE', true, {
      code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      severity: 'REJECT',
      message:
        pc001.message ||
        'PC-001 fail-closed rejection: prohibited causal predicate detected in twin workflow inputs.',
      remediation:
        'Remove prohibited causal predicates (never downgrade to RELATED_TO) and resubmit clean observational text.',
    });
  }

  // 4. Fail-closed secret-leakage scan
  const secretScan = scanForEmbeddedSecrets(compositeText);
  if (!secretScan.ok) {
    setFailure('REJECTED', 'REFUSED_SECRET_IN_BUNDLE_INPUT', true, {
      code: 'REFUSED_SECRET_IN_BUNDLE_INPUT',
      severity: 'REJECT',
      message: `Potential secret (${secretScan.matched}) detected in twin workflow state.`,
      remediation:
        'Strip all credentials/API keys from prompts and staged inputs; credentials are customer-supplied at runtime only.',
    });
  }

  // 5. Veritas native MCP non-source-identity guard across all canonical & staged records
  for (const c of canonicalRecords) {
    const vg = assertNotVeritasSourceIdentity({
      source_id: c.source_id,
      source_locator: c.source_locator,
    });
    if (!vg.ok) {
      setFailure('REJECTED', 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY', true, {
        code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        severity: 'REJECT',
        message: vg.message,
        remediation: 'Replace Veritas MCP locator with pinned repository source_id + source_locator triad.',
      });
      break;
    }
  }
  for (const s of stagedRecords) {
    const vg = assertNotVeritasSourceIdentity({
      source_id: s.source_id,
      source_locator: s.source_locator,
    });
    if (!vg.ok) {
      setFailure('REJECTED', 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY', true, {
        code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        severity: 'REJECT',
        message: vg.message,
        remediation: 'Use staged://local/<filename> provenance rather than Veritas MCP as source identity.',
      });
      break;
    }
  }

  // 6. Requested capabilities & boundary check
  const capById = new Map(capabilities.map((c) => [c.capability_id, c]));
  for (const capId of requestedCapabilities) {
    const cap = capById.get(capId);
    if (!cap) {
      setFailure('BLOCKED', 'BLOCKED_UNSUPPORTED_CAPABILITY', false, {
        code: 'BLOCKED_UNSUPPORTED_CAPABILITY',
        severity: 'BLOCK',
        message: `Requested capability "${capId}" is not declared in this organization workflow model.`,
        remediation: `Use only declared supported capabilities (${capabilities
          .filter((c) => c.supported)
          .map((c) => c.capability_id)
          .join(', ')}).`,
      });
      continue;
    }
    const boundary = enforceBoundaryOperation({
      zone: cap.boundary_zone,
      operation: cap.operation,
      target: `twin_capability:${cap.capability_id}`,
    });
    if (!boundary.ok) {
      setFailure('REJECTED', 'REFUSED_ABOVE_BOUNDARY_WRITE', true, {
        code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        severity: 'REJECT',
        message: boundary.message,
        remediation: 'Above-boundary SVG MCP is strictly READ-only; restrict writes to local below-boundary staging.',
      });
      continue;
    }
    if (!cap.supported) {
      setFailure('BLOCKED', 'BLOCKED_UNSUPPORTED_CAPABILITY', false, {
        code: 'BLOCKED_UNSUPPORTED_CAPABILITY',
        severity: 'BLOCK',
        message: `Capability "${cap.capability_id}" (${cap.name}) is currently unsupported in this local runtime.`,
        remediation:
          'Keep execution within local stdio / staged workflows until external hosting and Jesse authorization complete.',
      });
    }
  }

  // 7. Snapshot freshness / staleness check
  const snapMs = Date.parse(fixedSnapshotUtc);
  const evalMs = Date.parse(evaluationUtc);
  // Compare exact elapsed milliseconds. Rounded hours are for display only.
  const elapsedMs = evalMs - snapMs;
  const withinWindow = elapsedMs >= 0 && elapsedMs <= maxAgeHours * 3_600_000;
  let snapshotAgeHours: number | null = null;
  if (Number.isNaN(snapMs) || Number.isNaN(evalMs)) {
    setFailure('BLOCKED', 'BLOCKED_STALE_SNAPSHOT', false, {
      code: 'BLOCKED_STALE_SNAPSHOT',
      severity: 'BLOCK',
      message: 'Snapshot UTC or evaluation UTC is missing or invalid ISO-8601.',
      remediation: 'Set a valid ISO-8601 fixed_snapshot_utc before running preflight.',
    });
  } else {
    snapshotAgeHours = Math.round(((evalMs - snapMs) / 3_600_000) * 1000) / 1000;
    if (Number.isFinite(maxAgeHours) && maxAgeHours > 0 && !withinWindow) {
      setFailure('BLOCKED', 'BLOCKED_STALE_SNAPSHOT', false, {
        code: 'BLOCKED_STALE_SNAPSHOT',
        severity: 'BLOCK',
        message: elapsedMs < 0
          ? `Snapshot (${fixedSnapshotUtc}) is later than evaluation (${evaluationUtc}).`
          : `Snapshot age ${elapsedMs} ms exceeds ${maxAgeHours}h at ${evaluationUtc}.`,
        remediation: `Verify the clock and regenerate the snapshot from source data within the ${maxAgeHours}h window.`,
      });
    }
  }

  // 8. Required dependency verification
  const missingRequiredDeps = dependencies.filter((d) => d.required && d.status !== 'SATISFIED');
  if (missingRequiredDeps.length > 0) {
    for (const dep of missingRequiredDeps) {
      setFailure('BLOCKED', 'BLOCKED_MISSING_DEPENDENCY', false, {
        code: 'BLOCKED_MISSING_DEPENDENCY',
        severity: 'BLOCK',
        message: `Required dependency "${dep.dep_id}" (${dep.name}) is ${dep.status}: ${dep.detail}`,
        remediation: `Satisfy required dependency "${dep.dep_id}" (${dep.detail}) before proceeding.`,
      });
    }
  }

  // 9. Strip caller VERIFIED_FACT across prompts/workflow summaries (Correction 2)
  const cleanText = (txt: string): string => {
    const res = stripCallerVerifiedFact(txt);
    if (res.stripped) verifiedFactStripped = true;
    return res.cleaned;
  };

  const sanitizedPrompts = prompts
    .map((p) => ({
      prompt_id: p.prompt_id.trim(),
      text: cleanText(p.text.trim()),
      utc_timestamp: p.utc_timestamp.trim(),
      target_action: p.target_action,
    }))
    .sort((a, b) => (a.prompt_id < b.prompt_id ? -1 : a.prompt_id > b.prompt_id ? 1 : 0));

  const sanitizedStaged = stagedRecords
    .map((s) => ({
      id: s.id.trim(),
      filename: s.filename.trim(),
      sha256: s.sha256.trim().toLowerCase(),
      stagedAt: s.stagedAt.trim(),
      source_id: cleanText(s.source_id.trim()),
      source_locator: s.source_locator.trim(),
      bytes: Number.isFinite(s.bytes) && s.bytes >= 0 ? s.bytes : 0,
    }))
    .sort((a, b) => (a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : a.filename.localeCompare(b.filename)));

  const sanitizedCanonical = canonicalRecords
    .map((c) => ({
      id: c.id.trim(),
      path: c.path.trim(),
      commit_sha: c.commit_sha.trim(),
      source_id: c.source_id.trim(),
      source_locator: c.source_locator.trim(),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const sanitizedWorkflow = workflowRecords
    .map((w) => ({
      id: w.id.trim(),
      kind: w.kind.trim(),
      utc_timestamp: w.utc_timestamp.trim(),
      receipt_sha256: w.receipt_sha256.trim().toLowerCase(),
      summary: cleanText(w.summary.trim()),
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  if (verifiedFactStripped) {
    findings.push({
      code: 'STRIPPED_CALLER_VERIFIED_FACT',
      severity: 'ADVISORY',
      message: 'Caller-supplied VERIFIED_FACT marker was stripped before RFC 8785 state hashing.',
      remediation: 'Only Human Supervisor review may promote claims beyond GENERATED_ANALYSIS / STAGED_UNVERIFIED.',
    });
    recommendations.push(
      'Keep stripped claims labeled STAGED_UNVERIFIED / GENERATED_ANALYSIS until human review.'
    );
  }

  // 10. Reuse Step 4 runDigitalTwinPreflightShadow when no REJECTED failure occurred
  const currentVerdict = verdict as TwinWorkflowVerdict;
  if (currentVerdict !== 'REJECTED') {
    const shadow = await runDigitalTwinPreflightShadow({
      twin_id: twinId,
      prompt: sanitizedPrompts.map((p) => p.text).join('\n') || 'Digital Twin Workflow Preflight',
      canonical_ref_ids: sanitizedCanonical.map((c) => c.id),
      staged_ref_digests: sanitizedStaged.map((s) => ({
        filename: s.filename,
        sha256: s.sha256,
      })),
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      boundary_operation: 'READ',
      utc_timestamp: evaluationUtc,
    });
    if (shadow.ok && shadow.shadow_canonical_sha256) {
      shadowSha = shadow.shadow_canonical_sha256;
    }
  }

  // 11. Build Acceptance Criteria checklist
  const acceptanceCriteria: TwinAcceptanceCriterion[] = [
    {
      criterion_id: 'AC-NON-SIGNER',
      description: 'Digital twin operates strictly as validate/recommend shadow (can_sign=false, canonical_writes=0)',
      passed: !(input.request_signature || input.request_authorize || input.request_promote),
      severity: 'BLOCKING',
      evidence: 'can_sign=false, can_authorize=false, can_promote=false, canonical_writes=0',
    },
    {
      criterion_id: 'AC-PC001-FAIL-CLOSED',
      description: 'Zero prohibited causal predicates across all workflow inputs',
      passed: pc001.ok,
      severity: 'BLOCKING',
      evidence: pc001.ok ? 'PC-001 scan clean.' : `Refused: ${(pc001.prohibited_predicates || []).join(', ')}`,
    },
    {
      criterion_id: 'AC-ZERO-SECRETS',
      description: 'Zero embedded credentials or secret patterns in workflow inputs',
      passed: secretScan.ok,
      severity: 'BLOCKING',
      evidence: secretScan.ok ? 'Secret scan clean.' : `Refused pattern: ${secretScan.matched}`,
    },
    {
      criterion_id: 'AC-SNAPSHOT-FRESH',
      description: `Fixed snapshot age within ${Number.isFinite(maxAgeHours) ? maxAgeHours : DEFAULT_MAX_SNAPSHOT_AGE_HOURS}h window`,
      passed:
        snapshotAgeHours !== null &&
        Number.isFinite(maxAgeHours) &&
        maxAgeHours > 0 &&
        withinWindow,
      severity: 'BLOCKING',
      evidence:
        snapshotAgeHours === null
          ? 'Invalid snapshot timestamp.'
          : `snapshot_age_hours=${snapshotAgeHours} (max=${maxAgeHours})`,
    },
    {
      criterion_id: 'AC-REQUIRED-DEPS',
      description: 'All required workflow dependencies satisfied',
      passed: missingRequiredDeps.length === 0,
      severity: 'BLOCKING',
      evidence:
        missingRequiredDeps.length === 0
          ? `${dependencies.filter((d) => d.required).length} required dependency(ies) satisfied.`
          : `Missing/unsatisfied: ${missingRequiredDeps.map((d) => d.dep_id).join(', ')}`,
    },
    {
      criterion_id: 'AC-SUPPORTED-CAPABILITIES',
      description: 'All requested capabilities supported within permitted boundary',
      passed: !findings.some(
        (f) =>
          f.code === 'BLOCKED_UNSUPPORTED_CAPABILITY' || f.code === 'REFUSED_ABOVE_BOUNDARY_WRITE'
      ),
      severity: 'BLOCKING',
      evidence: `requested=[${requestedCapabilities.join(', ')}]`,
    },
    {
      criterion_id: 'AC-VERITAS-NON-IDENTITY',
      description: 'Veritas native MCP remains UNVERIFIED and is not claimed as source identity',
      passed: !findings.some((f) => f.code === 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY'),
      severity: 'BLOCKING',
      evidence: 'veritas_native_mcp_status=UNVERIFIED, native_registration=NOT_ESTABLISHED',
    },
  ];

  if (verdict === 'PASS') {
    recommendations.push(
      'Preflight PASS: safe to proceed with customer-controlled execution (Prompt dispatch or Step 5 local MCP bundle generation). Twin does not sign or authorize; canonical writes remain 0.'
    );
  }

  // 12. Compute deterministic RFC 8785 hashes for Organization State and Preflight Report
  const safeMaxAge = Number.isFinite(maxAgeHours) && maxAgeHours > 0 ? maxAgeHours : DEFAULT_MAX_SNAPSHOT_AGE_HOURS;
  const orgStateObj = {
    schema_version: DIGITAL_TWIN_SCHEMA_VERSION,
    org_id: orgId,
    twin_id: twinId,
    state_version: stateVersion,
    target_action: input.target_action,
    fixed_snapshot_utc: fixedSnapshotUtc,
    evaluation_utc: evaluationUtc,
    max_snapshot_age_hours: safeMaxAge,
    prompts: sanitizedPrompts,
    staged_records: sanitizedStaged,
    canonical_records: sanitizedCanonical,
    workflow_records: sanitizedWorkflow,
    artifact_hashes: artifactHashes,
    requested_capabilities: [...requestedCapabilities].sort(),
    canonical: false,
    can_sign: false,
    can_authorize: false,
    can_promote: false,
    canonical_writes: 0,
  };

  const stateHash = await canonicalSha256RFC8785(orgStateObj);

  const reportCore = {
    schema_version: DIGITAL_TWIN_REPORT_SCHEMA_VERSION,
    org_state_schema_version: DIGITAL_TWIN_SCHEMA_VERSION,
    org_id: orgId,
    twin_id: twinId,
    state_version: stateVersion,
    target_action: input.target_action,
    verdict,
    ok: verdict === 'PASS',
    quarantined,
    reason_code: reasonCode,
    fixed_snapshot_utc: fixedSnapshotUtc,
    evaluation_utc: evaluationUtc,
    snapshot_age_hours: snapshotAgeHours,
    max_snapshot_age_hours: safeMaxAge,
    role: 'PREFLIGHT_SHADOW' as const,
    can_sign: false as const,
    can_authorize: false as const,
    can_promote: false as const,
    gate_e3_authority: false as const,
    canonical: false as const,
    canonical_writes: 0 as const,
    canonicalization: 'RFC8785' as const,
    output_label: GENERATED_OUTPUT_LABEL,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false as const,
    native_registration_status: 'NOT_ESTABLISHED' as const,
    mcp_transport: 'STDIO_LOCAL_ONLY' as const,
    verified_fact_stripped: verifiedFactStripped,
    permissions: DEFAULT_TWIN_PERMISSIONS,
    capabilities,
    dependencies,
    acceptance_criteria: acceptanceCriteria,
    findings,
    recommendations,
    provenance_summary: {
      canonical_count: sanitizedCanonical.length,
      staged_count: sanitizedStaged.length,
      workflow_record_count: sanitizedWorkflow.length,
      canonical_label: CANONICAL_PROVENANCE_LABEL as typeof CANONICAL_PROVENANCE_LABEL,
      staged_label: STAGED_LOCAL_LABEL as typeof STAGED_LOCAL_LABEL,
      staged_epistemic_tag: STAGED_EPISTEMIC_TAG as typeof STAGED_EPISTEMIC_TAG,
    },
    artifact_hashes: artifactHashes,
    state_rfc8785_sha256: stateHash.sha256,
    shadow_canonical_sha256: shadowSha,
    holds,
  };

  const reportHash = await canonicalSha256RFC8785(reportCore);

  return {
    ...reportCore,
    report_rfc8785_json: reportHash.canonical,
    report_rfc8785_sha256: reportHash.sha256,
  };
}

// =========================================================================
// Client-Local IndexedDB Persistence for Versioned Organization States
// Strictly BELOW boundary (STAGED_LOCAL / NON_CANONICAL), zero browser web storage
// =========================================================================

function resolveTwinIDB(override?: IDBFactory): IDBFactory {
  const factory = override ?? (typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined);
  if (!factory) {
    throw new Error('IndexedDB is unavailable in this browser context.');
  }
  return factory;
}

function openTwinDb(idbFactory?: IDBFactory): Promise<IDBDatabase> {
  const factory = resolveTwinIDB(idbFactory);
  return new Promise((resolve, reject) => {
    const req = factory.open(DIGITAL_TWIN_DB_NAME, DIGITAL_TWIN_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DIGITAL_TWIN_STORE_NAME)) {
        db.createObjectStore(DIGITAL_TWIN_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open Digital Twin IndexedDB store.'));
  });
}

function runTwinTx<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DIGITAL_TWIN_STORE_NAME, mode);
    const store = tx.objectStore(DIGITAL_TWIN_STORE_NAME);
    const req = executor(store);
    let resultValue: T;
    req.onsuccess = () => {
      resultValue = req.result;
    };
    req.onerror = () => reject(req.error || new Error('Digital Twin IndexedDB request failed.'));
    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error || new Error('Digital Twin IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('Digital Twin IndexedDB transaction aborted.'));
  });
}

export function revalidatePersistedOrgState(
  rawRow: unknown
): Readonly<PersistedDigitalTwinOrgState> | null {
  if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) return null;
  const row = rawRow as Record<string, unknown>;
  if (
    typeof row.id !== 'string' ||
    typeof row.org_id !== 'string' ||
    typeof row.twin_id !== 'string' ||
    typeof row.state_version !== 'number' ||
    !Number.isInteger(row.state_version) ||
    row.state_version < 1 ||
    typeof row.fixed_snapshot_utc !== 'string' ||
    typeof row.evaluation_utc !== 'string' ||
    typeof row.prompt_summary !== 'string' ||
    typeof row.state_rfc8785_sha256 !== 'string' ||
    typeof row.report_rfc8785_sha256 !== 'string'
  ) {
    return null;
  }

  // Correction (1): Drop tampered persisted entries containing PC-001 predicates
  const pc001 = scanRawTextPC001(`${row.org_id}\n${row.twin_id}\n${row.prompt_summary}`);
  if (!pc001.ok) return null;

  // Correction (2): Strip tampered VERIFIED_FACT and force non-canonical / non-signer invariants
  const sumStrip = stripCallerVerifiedFact(row.prompt_summary);
  const stripped = Boolean(
    row.verified_fact_stripped ||
      sumStrip.stripped ||
      (typeof row.epistemic_tag === 'string' && /\bVERIFIED_FACT\b/.test(row.epistemic_tag))
  );

  const verdict: TwinWorkflowVerdict =
    row.verdict === 'PASS' || row.verdict === 'BLOCKED' || row.verdict === 'REJECTED'
      ? row.verdict
      : 'BLOCKED';

  const targetAction: DigitalTwinOrgStateInput['target_action'] =
    row.target_action === 'prompt_dispatch' ||
    row.target_action === 'step5_mcp_bundle' ||
    row.target_action === 'workflow_preflight'
      ? row.target_action
      : 'workflow_preflight';

  const hashesObj =
    row.artifact_hashes && typeof row.artifact_hashes === 'object' && !Array.isArray(row.artifact_hashes)
      ? (row.artifact_hashes as Record<string, unknown>)
      : {};

  return Object.freeze({
    id: row.id,
    schema_version: DIGITAL_TWIN_SCHEMA_VERSION,
    org_id: row.org_id,
    twin_id: row.twin_id,
    state_version: row.state_version,
    target_action: targetAction,
    verdict,
    reason_code: typeof row.reason_code === 'string' ? (row.reason_code as TwinWorkflowReasonCode) : null,
    fixed_snapshot_utc: row.fixed_snapshot_utc,
    evaluation_utc: row.evaluation_utc,
    prompt_summary: sumStrip.cleaned.slice(0, 240),
    canonical_count:
      typeof row.canonical_count === 'number' && Number.isFinite(row.canonical_count) && row.canonical_count >= 0
        ? row.canonical_count
        : 0,
    staged_count:
      typeof row.staged_count === 'number' && Number.isFinite(row.staged_count) && row.staged_count >= 0
        ? row.staged_count
        : 0,
    workflow_record_count:
      typeof row.workflow_record_count === 'number' &&
      Number.isFinite(row.workflow_record_count) &&
      row.workflow_record_count >= 0
        ? row.workflow_record_count
        : 0,
    state_rfc8785_sha256: row.state_rfc8785_sha256.toLowerCase(),
    report_rfc8785_sha256: row.report_rfc8785_sha256.toLowerCase(),
    artifact_hashes: Object.freeze({
      call_for_tools_sha256:
        typeof hashesObj.call_for_tools_sha256 === 'string' ? hashesObj.call_for_tools_sha256 : null,
      skills_md_sha256:
        typeof hashesObj.skills_md_sha256 === 'string' ? hashesObj.skills_md_sha256 : null,
      manifest_sha256:
        typeof hashesObj.manifest_sha256 === 'string' ? hashesObj.manifest_sha256 : null,
      mcp_zip_sha256:
        typeof hashesObj.mcp_zip_sha256 === 'string' ? hashesObj.mcp_zip_sha256 : null,
    }),
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL' as const,
    staging_label: STAGED_LOCAL_LABEL,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    canonical: false as const,
    can_sign: false as const,
    can_authorize: false as const,
    can_promote: false as const,
    canonical_writes: 0 as const,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    native_registration_status: 'NOT_ESTABLISHED' as const,
    ...(stripped ? { verified_fact_stripped: true } : {}),
  });
}

/**
 * Persists a versioned Digital Twin Org State snapshot below boundary in IndexedDB.
 * Refuses PC-001 or secret-tainted summaries BEFORE opening a readwrite transaction.
 */
export async function saveDigitalTwinOrgState(
  report: DigitalTwinPreflightReport,
  promptSummary: string,
  idbFactory?: IDBFactory
): Promise<
  | { ok: true; state: Readonly<PersistedDigitalTwinOrgState> }
  | { ok: false; reason_code: string; message: string }
> {
  const pc001 = scanRawTextPC001(`${report.org_id}\n${report.twin_id}\n${promptSummary}`);
  if (!pc001.ok) {
    return {
      ok: false,
      reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
      message: pc001.message || 'PC-001 fail-closed rejection before saving org workflow state.',
    };
  }
  const secretCheck = scanForEmbeddedSecrets(promptSummary);
  if (!secretCheck.ok) {
    return {
      ok: false,
      reason_code: 'REFUSED_SECRET_IN_BUNDLE_INPUT',
      message: `Secret (${secretCheck.matched}) refused before saving org workflow state.`,
    };
  }

  const sumStrip = stripCallerVerifiedFact(promptSummary.slice(0, 240));
  const record: PersistedDigitalTwinOrgState = {
    id: `twin-v${report.state_version}:${report.report_rfc8785_sha256.slice(0, 16)}`,
    schema_version: DIGITAL_TWIN_SCHEMA_VERSION,
    org_id: report.org_id,
    twin_id: report.twin_id,
    state_version: report.state_version,
    target_action: report.target_action,
    verdict: report.verdict,
    reason_code: report.reason_code,
    fixed_snapshot_utc: report.fixed_snapshot_utc,
    evaluation_utc: report.evaluation_utc,
    prompt_summary: sumStrip.cleaned,
    canonical_count: report.provenance_summary.canonical_count,
    staged_count: report.provenance_summary.staged_count,
    workflow_record_count: report.provenance_summary.workflow_record_count,
    state_rfc8785_sha256: report.state_rfc8785_sha256,
    report_rfc8785_sha256: report.report_rfc8785_sha256,
    artifact_hashes: { ...report.artifact_hashes },
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    staging_label: STAGED_LOCAL_LABEL,
    epistemic_tag: STAGED_EPISTEMIC_TAG,
    canonical: false,
    can_sign: false,
    can_authorize: false,
    can_promote: false,
    canonical_writes: 0,
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    native_registration_status: 'NOT_ESTABLISHED',
    ...(report.verified_fact_stripped || sumStrip.stripped ? { verified_fact_stripped: true } : {}),
  };

  // Sanity verify RFC 8785 serializability before persist
  try {
    canonicalizeJsonRFC8785(record);
  } catch (err) {
    return {
      ok: false,
      reason_code:
        err instanceof CanonicalJsonError ? err.code : 'REFUSED_NON_FINITE_NUMBER',
      message: err instanceof Error ? err.message : 'Failed to canonicalize org state.',
    };
  }

  let db: IDBDatabase;
  try {
    db = await openTwinDb(idbFactory);
  } catch (err) {
    return {
      ok: false,
      reason_code: 'INDEXEDDB_UNAVAILABLE',
      message: err instanceof Error ? err.message : 'IndexedDB unavailable.',
    };
  }

  try {
    await runTwinTx(db, 'readwrite', (store) => store.put(record));
    return { ok: true, state: Object.freeze(record) };
  } finally {
    db.close();
  }
}

export async function getDigitalTwinOrgStates(
  idbFactory?: IDBFactory
): Promise<ReadonlyArray<Readonly<PersistedDigitalTwinOrgState>>> {
  const db = await openTwinDb(idbFactory);
  try {
    const rows = await runTwinTx<unknown[]>(db, 'readonly', (store) => store.getAll());
    const valid: Readonly<PersistedDigitalTwinOrgState>[] = [];
    for (const row of rows || []) {
      const checked = revalidatePersistedOrgState(row);
      if (checked) valid.push(checked);
    }
    valid.sort((a, b) => b.state_version - a.state_version || b.evaluation_utc.localeCompare(a.evaluation_utc));
    return Object.freeze(valid.slice(0, MAX_STORED_ORG_STATES));
  } finally {
    db.close();
  }
}

export async function clearDigitalTwinOrgStates(idbFactory?: IDBFactory): Promise<void> {
  const db = await openTwinDb(idbFactory);
  try {
    await runTwinTx(db, 'readwrite', (store) => store.clear());
  } finally {
    db.close();
  }
}
