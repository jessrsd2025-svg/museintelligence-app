import {
  CanonicalJsonError,
  canonicalSha256RFC8785,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';
import {
  assertNotVeritasSourceIdentity,
  type BoundaryOperation,
  type BoundaryZone,
  enforceBoundaryOperation,
  VERITAS_NATIVE_MCP_STATUS,
} from './coordinationRuntime.ts';
import {
  CANONICAL_PROVENANCE_LABEL,
  GENERATED_OUTPUT_LABEL,
  scanRawTextPC001,
} from './promptRetrieval.ts';
import { sanitizeStagedFilename, STAGED_LOCAL_LABEL } from './stagedFiles.ts';
import { sha256Hex } from './validators.ts';

// =========================================================================
// Executable Step 5 Package Generation Interfaces (NOT documentation-only):
// - skills.md artifact builder & validator
// - call-for-tools.json RFC 8785 artifact builder & validator
// - MCP ZIP deterministic manifest & entry plan builder (dry-run ready for Step 5)
// =========================================================================

export type PackageInterfaceRejectionCode =
  | 'PC001_PROHIBITED_CAUSAL_PREDICATE'
  | 'REFUSED_ABOVE_BOUNDARY_WRITE'
  | 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY'
  | 'REFUSED_INVALID_PACKAGE_SPEC'
  | 'REFUSED_UNSAFE_ZIP_ENTRY_PATH'
  | 'REFUSED_DUPLICATE_ZIP_ENTRY_PATH'
  | 'REFUSED_NON_FINITE_NUMBER';

export interface PackageInterfaceFailure {
  ok: false;
  reason_code: PackageInterfaceRejectionCode;
  quarantined: boolean;
  message: string;
}

export interface SkillEntrySpec {
  skill_id: string;
  title: string;
  summary: string;
  boundary_zone: BoundaryZone;
  operation: BoundaryOperation;
  source_id: string;
  source_locator: string;
  retrieval_timestamp: string;
}

export interface SkillsMdArtifactSpec {
  package_id: string;
  version: string;
  utc_timestamp?: string;
  skills: ReadonlyArray<SkillEntrySpec>;
}

export interface BuiltTextArtifact {
  filename: string;
  media_type: string;
  content: string;
  bytes: number;
  sha256: string;
  canonical_spec_sha256: string;
  canonicalization: 'RFC8785';
  provenance_label: typeof GENERATED_OUTPUT_LABEL;
  boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL';
  canonical: false;
  can_sign: false;
  verified_fact_stripped: boolean;
}

export interface CallForToolEntrySpec {
  tool_id: string;
  name: string;
  description: string;
  boundary_zone: BoundaryZone;
  operation: BoundaryOperation;
  input_schema_keys: ReadonlyArray<string>;
  source_id: string;
  source_locator: string;
  retrieval_timestamp: string;
}

export interface CallForToolsSpec {
  package_id: string;
  version: string;
  utc_timestamp?: string;
  tools: ReadonlyArray<CallForToolEntrySpec>;
}

export interface McpZipExtraEntrySpec {
  entry_path: string;
  content: string;
  provenance_label: typeof CANONICAL_PROVENANCE_LABEL | typeof STAGED_LOCAL_LABEL;
  source_id: string;
  source_locator: string;
}

export interface McpZipPackageSpec {
  package_id: string;
  version: string;
  utc_timestamp?: string;
  skills_spec: SkillsMdArtifactSpec;
  call_for_tools_spec: CallForToolsSpec;
  extra_entries?: ReadonlyArray<McpZipExtraEntrySpec>;
}

export interface McpZipEntryDescriptor {
  entry_path: string;
  media_type: string;
  bytes: number;
  sha256: string;
  provenance_label: string;
  canonical: false;
}

export interface McpZipPackagePlan {
  ok: true;
  package_id: string;
  version: string;
  utc_timestamp: string;
  zip_filename: string;
  zip_binary_emitted: false;
  ready_for_step5_emission: true;
  canonical_writes: 0;
  canonicalization: 'RFC8785';
  output_label: typeof GENERATED_OUTPUT_LABEL;
  boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL';
  veritas_native_mcp_status: typeof VERITAS_NATIVE_MCP_STATUS;
  veritas_is_source_identity: false;
  digital_twin_signer_allowed: false;
  verified_fact_stripped: boolean;
  skills_md: BuiltTextArtifact;
  call_for_tools_json: BuiltTextArtifact;
  manifest_json: BuiltTextArtifact;
  entries: ReadonlyArray<Readonly<McpZipEntryDescriptor>>;
  holds: {
    instruction_parity: 'HOLD';
    mcp_acceptance: 'HOLD';
    release: 'HOLD';
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE';
  };
}

function validateSafeZipEntryPath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const trimmed = rawPath.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
    return null;
  }
  const segments = trimmed.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  const leaf = sanitizeStagedFilename(segments[segments.length - 1]);
  if (!leaf) return null;
  return segments.join('/');
}

/**
 * Executable Step 5 interface: validates and builds deterministic `skills.md` artifact
 * with PC-001 gate, SVG MCP boundary check, Veritas non-identity guard, VERIFIED_FACT strip,
 * and RFC 8785 spec hashing. Zero canonical writes.
 */
export async function buildSkillsMdArtifact(
  spec: SkillsMdArtifactSpec
): Promise<{ ok: true; artifact: BuiltTextArtifact } | PackageInterfaceFailure> {
  if (!spec || !spec.package_id?.trim() || !spec.version?.trim() || !Array.isArray(spec.skills)) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_PACKAGE_SPEC',
      quarantined: false,
      message: 'skills.md spec requires package_id, version, and skills[].',
    };
  }

  const utc = spec.utc_timestamp || new Date().toISOString();
  let anyVfStripped = false;
  const sanitizedSkills: SkillEntrySpec[] = [];

  for (const skill of spec.skills) {
    const composite = [
      skill.skill_id,
      skill.title,
      skill.summary,
      skill.source_id,
      skill.source_locator,
    ].join('\n');
    const pc001 = scanRawTextPC001(composite);
    if (!pc001.ok) {
      return {
        ok: false,
        reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        quarantined: true,
        message: pc001.message || 'PC-001 rejection in skills.md spec.',
      };
    }

    const boundary = enforceBoundaryOperation({
      zone: skill.boundary_zone,
      operation: skill.operation,
      target: `skill:${skill.skill_id}`,
    });
    if (!boundary.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        message: boundary.message,
      };
    }

    const veritas = assertNotVeritasSourceIdentity({
      source_id: skill.source_id,
      source_locator: skill.source_locator,
    });
    if (!veritas.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: veritas.message,
      };
    }

    const titleClean = stripCallerVerifiedFact(skill.title);
    const summaryClean = stripCallerVerifiedFact(skill.summary);
    if (titleClean.stripped || summaryClean.stripped) anyVfStripped = true;

    sanitizedSkills.push({
      ...skill,
      title: titleClean.cleaned,
      summary: summaryClean.cleaned,
    });
  }

  sanitizedSkills.sort((a, b) => a.skill_id.localeCompare(b.skill_id));

  let canonicalSpecSha: string;
  try {
    const hashedSpec = await canonicalSha256RFC8785({
      package_id: spec.package_id.trim(),
      version: spec.version.trim(),
      utc_timestamp: utc,
      skills: sanitizedSkills,
    });
    canonicalSpecSha = hashedSpec.sha256;
  } catch (err) {
    return {
      ok: false,
      reason_code:
        err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER'
          ? 'REFUSED_NON_FINITE_NUMBER'
          : 'REFUSED_INVALID_PACKAGE_SPEC',
      quarantined: true,
      message: err instanceof Error ? err.message : 'RFC 8785 canonicalization failed.',
    };
  }

  const lines: string[] = [
    `# ${spec.package_id.trim()} — skills.md`,
    '',
    `- **status:** ${GENERATED_OUTPUT_LABEL}`,
    `- **version:** ${spec.version.trim()}`,
    `- **utc_timestamp:** ${utc}`,
    `- **canonicalization:** RFC8785`,
    `- **canonical_spec_sha256:** ${canonicalSpecSha}`,
    `- **boundary_policy:** SVG MCP READ above boundary / local staged WRITE below boundary`,
    `- **veritas_native_mcp_status:** ${VERITAS_NATIVE_MCP_STATUS} (not source identity; not simulated)`,
    `- **digital_twin_policy:** PREFLIGHT_SHADOW only (can_sign=false; gate_e3_authority=false)`,
    `- **gate_e3:** DEFERRED_NEO4J_MCP_NODE`,
    '',
    '## Registered Skills',
    '',
  ];

  if (sanitizedSkills.length === 0) {
    lines.push('_No skills registered in this package plan._');
  } else {
    for (const s of sanitizedSkills) {
      lines.push(`### ${s.skill_id} — ${s.title}`);
      lines.push('');
      lines.push(`- **boundary_zone:** \`${s.boundary_zone}\` (\`${s.operation}\`)`);
      lines.push(`- **provenance:** \`${s.source_id}\` · \`${s.source_locator}\` · \`${s.retrieval_timestamp}\``);
      lines.push(`- **summary:** ${s.summary}`);
      lines.push('');
    }
  }

  const content = lines.join('\n');
  const encoded = new TextEncoder().encode(content);
  const sha256 = await sha256Hex(encoded);

  return {
    ok: true,
    artifact: {
      filename: 'skills.md',
      media_type: 'text/markdown; charset=utf-8',
      content,
      bytes: encoded.byteLength,
      sha256,
      canonical_spec_sha256: canonicalSpecSha,
      canonicalization: 'RFC8785',
      provenance_label: GENERATED_OUTPUT_LABEL,
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      canonical: false,
      can_sign: false,
      verified_fact_stripped: anyVfStripped,
    },
  };
}

/**
 * Executable Step 5 interface: validates and builds deterministic RFC 8785 `call-for-tools.json`.
 */
export async function buildCallForToolsJsonArtifact(
  spec: CallForToolsSpec
): Promise<{ ok: true; artifact: BuiltTextArtifact } | PackageInterfaceFailure> {
  if (!spec || !spec.package_id?.trim() || !spec.version?.trim() || !Array.isArray(spec.tools)) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_PACKAGE_SPEC',
      quarantined: false,
      message: 'call-for-tools.json spec requires package_id, version, and tools[].',
    };
  }

  const utc = spec.utc_timestamp || new Date().toISOString();
  let anyVfStripped = false;
  const sanitizedTools: Array<{
    tool_id: string;
    name: string;
    description: string;
    boundary_zone: BoundaryZone;
    operation: BoundaryOperation;
    input_schema_keys: string[];
    provenance: {
      source_id: string;
      source_locator: string;
      retrieval_timestamp: string;
    };
  }> = [];

  for (const tool of spec.tools) {
    const composite = [
      tool.tool_id,
      tool.name,
      tool.description,
      tool.source_id,
      tool.source_locator,
      ...(tool.input_schema_keys || []),
    ].join('\n');
    const pc001 = scanRawTextPC001(composite);
    if (!pc001.ok) {
      return {
        ok: false,
        reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        quarantined: true,
        message: pc001.message || 'PC-001 rejection in call-for-tools.json spec.',
      };
    }

    const boundary = enforceBoundaryOperation({
      zone: tool.boundary_zone,
      operation: tool.operation,
      target: `tool:${tool.tool_id}`,
    });
    if (!boundary.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_ABOVE_BOUNDARY_WRITE',
        quarantined: true,
        message: boundary.message,
      };
    }

    const veritas = assertNotVeritasSourceIdentity({
      source_id: tool.source_id,
      source_locator: tool.source_locator,
    });
    if (!veritas.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: veritas.message,
      };
    }

    const nameClean = stripCallerVerifiedFact(tool.name);
    const descClean = stripCallerVerifiedFact(tool.description);
    if (nameClean.stripped || descClean.stripped) anyVfStripped = true;

    sanitizedTools.push({
      tool_id: tool.tool_id.trim(),
      name: nameClean.cleaned,
      description: descClean.cleaned,
      boundary_zone: tool.boundary_zone,
      operation: tool.operation,
      input_schema_keys: [...(tool.input_schema_keys || [])].sort(),
      provenance: {
        source_id: tool.source_id.trim(),
        source_locator: tool.source_locator.trim(),
        retrieval_timestamp: tool.retrieval_timestamp.trim(),
      },
    });
  }

  sanitizedTools.sort((a, b) => a.tool_id.localeCompare(b.tool_id));

  const documentObj = {
    schema: 'museintelligence.call-for-tools.v1',
    canonicalization: 'RFC8785',
    package_id: spec.package_id.trim(),
    version: spec.version.trim(),
    utc_timestamp: utc,
    output_label: GENERATED_OUTPUT_LABEL,
    canonical: false,
    canonical_writes: 0,
    svg_mcp_above_boundary: 'READ_ONLY',
    staged_local_below_boundary: 'STAGED_WRITE_ALLOWED',
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    digital_twin_can_sign: false,
    gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
    tools: sanitizedTools,
  };

  try {
    const { canonical, sha256 } = await canonicalSha256RFC8785(documentObj);
    const bytes = new TextEncoder().encode(canonical).byteLength;
    return {
      ok: true,
      artifact: {
        filename: 'call-for-tools.json',
        media_type: 'application/json; charset=utf-8',
        content: canonical,
        bytes,
        sha256,
        canonical_spec_sha256: sha256,
        canonicalization: 'RFC8785',
        provenance_label: GENERATED_OUTPUT_LABEL,
        boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
        canonical: false,
        can_sign: false,
        verified_fact_stripped: anyVfStripped,
      },
    };
  } catch (err) {
    return {
      ok: false,
      reason_code:
        err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER'
          ? 'REFUSED_NON_FINITE_NUMBER'
          : 'REFUSED_INVALID_PACKAGE_SPEC',
      quarantined: true,
      message: err instanceof Error ? err.message : 'RFC 8785 canonicalization failed.',
    };
  }
}

/**
 * Executable Step 5 MCP ZIP package interface (dry-run staged manifest & entry plan).
 * Assembles validated `skills.md` + `call-for-tools.json` + extra staged entries + RFC 8785
 * `manifest.json` with deterministic SHA-256 digests. Emits zero filesystem/canonical writes.
 */
export async function prepareMcpZipPackagePlan(
  spec: McpZipPackageSpec
): Promise<McpZipPackagePlan | PackageInterfaceFailure> {
  if (!spec || !spec.package_id?.trim() || !spec.version?.trim()) {
    return {
      ok: false,
      reason_code: 'REFUSED_INVALID_PACKAGE_SPEC',
      quarantined: false,
      message: 'MCP ZIP package plan requires package_id and version.',
    };
  }

  const utc = spec.utc_timestamp || new Date().toISOString();
  const safePkgId = spec.package_id.trim().replace(/[^A-Za-z0-9._-]/g, '-');
  const safeVer = spec.version.trim().replace(/[^A-Za-z0-9._-]/g, '-');

  const skillsRes = await buildSkillsMdArtifact({ ...spec.skills_spec, utc_timestamp: utc });
  if (!skillsRes.ok) return skillsRes;

  const toolsRes = await buildCallForToolsJsonArtifact({
    ...spec.call_for_tools_spec,
    utc_timestamp: utc,
  });
  if (!toolsRes.ok) return toolsRes;

  let anyVfStripped =
    skillsRes.artifact.verified_fact_stripped || toolsRes.artifact.verified_fact_stripped;

  const entries: McpZipEntryDescriptor[] = [
    {
      entry_path: 'skills.md',
      media_type: skillsRes.artifact.media_type,
      bytes: skillsRes.artifact.bytes,
      sha256: skillsRes.artifact.sha256,
      provenance_label: skillsRes.artifact.provenance_label,
      canonical: false,
    },
    {
      entry_path: 'call-for-tools.json',
      media_type: toolsRes.artifact.media_type,
      bytes: toolsRes.artifact.bytes,
      sha256: toolsRes.artifact.sha256,
      provenance_label: toolsRes.artifact.provenance_label,
      canonical: false,
    },
  ];
  const seenPaths = new Set<string>(['skills.md', 'call-for-tools.json', 'manifest.json']);

  for (const extra of spec.extra_entries || []) {
    const safePath = validateSafeZipEntryPath(extra.entry_path);
    if (!safePath) {
      return {
        ok: false,
        reason_code: 'REFUSED_UNSAFE_ZIP_ENTRY_PATH',
        quarantined: true,
        message: `Unsafe MCP ZIP entry path "${extra.entry_path}" refused fail-closed.`,
      };
    }
    if (seenPaths.has(safePath)) {
      return {
        ok: false,
        reason_code: 'REFUSED_DUPLICATE_ZIP_ENTRY_PATH',
        quarantined: true,
        message: `Duplicate MCP ZIP entry path "${safePath}" refused fail-closed.`,
      };
    }
    seenPaths.add(safePath);

    const pc001 = scanRawTextPC001(`${safePath}\n${extra.content}`);
    if (!pc001.ok) {
      return {
        ok: false,
        reason_code: 'PC001_PROHIBITED_CAUSAL_PREDICATE',
        quarantined: true,
        message: pc001.message || `PC-001 violation in ZIP entry "${safePath}".`,
      };
    }

    const veritas = assertNotVeritasSourceIdentity({
      source_id: extra.source_id,
      source_locator: extra.source_locator,
    });
    if (!veritas.ok) {
      return {
        ok: false,
        reason_code: 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY',
        quarantined: true,
        message: veritas.message,
      };
    }

    const vfClean = stripCallerVerifiedFact(extra.content);
    if (vfClean.stripped) anyVfStripped = true;
    const encoded = new TextEncoder().encode(vfClean.cleaned);
    const sha256 = await sha256Hex(encoded);
    entries.push({
      entry_path: safePath,
      media_type: safePath.endsWith('.json')
        ? 'application/json; charset=utf-8'
        : 'text/plain; charset=utf-8',
      bytes: encoded.byteLength,
      sha256,
      provenance_label: extra.provenance_label,
      canonical: false,
    });
  }

  entries.sort((a, b) => a.entry_path.localeCompare(b.entry_path));

  const manifestObj = {
    schema: 'museintelligence.mcp-zip-manifest.v1',
    canonicalization: 'RFC8785',
    package_id: spec.package_id.trim(),
    version: spec.version.trim(),
    utc_timestamp: utc,
    zip_filename: `${safePkgId}-${safeVer}-mcp-staged.zip`,
    zip_binary_emitted: false,
    ready_for_step5_emission: true,
    canonical_writes: 0,
    output_label: GENERATED_OUTPUT_LABEL,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    digital_twin_signer_allowed: false,
    entries,
    holds: {
      instruction_parity: 'HOLD',
      mcp_acceptance: 'HOLD',
      release: 'HOLD',
      gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
    },
  };

  const { canonical: manifestCanonical, sha256: manifestSha } =
    await canonicalSha256RFC8785(manifestObj);
  const manifestBytes = new TextEncoder().encode(manifestCanonical).byteLength;

  const manifestArtifact: BuiltTextArtifact = {
    filename: 'manifest.json',
    media_type: 'application/json; charset=utf-8',
    content: manifestCanonical,
    bytes: manifestBytes,
    sha256: manifestSha,
    canonical_spec_sha256: manifestSha,
    canonicalization: 'RFC8785',
    provenance_label: GENERATED_OUTPUT_LABEL,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    canonical: false,
    can_sign: false,
    verified_fact_stripped: anyVfStripped,
  };

  return {
    ok: true,
    package_id: spec.package_id.trim(),
    version: spec.version.trim(),
    utc_timestamp: utc,
    zip_filename: manifestObj.zip_filename,
    zip_binary_emitted: false,
    ready_for_step5_emission: true,
    canonical_writes: 0,
    canonicalization: 'RFC8785',
    output_label: GENERATED_OUTPUT_LABEL,
    boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
    veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
    veritas_is_source_identity: false,
    digital_twin_signer_allowed: false,
    verified_fact_stripped: anyVfStripped,
    skills_md: skillsRes.artifact,
    call_for_tools_json: toolsRes.artifact,
    manifest_json: manifestArtifact,
    entries: Object.freeze(entries.map((e) => Object.freeze(e))),
    holds: {
      instruction_parity: 'HOLD',
      mcp_acceptance: 'HOLD',
      release: 'HOLD',
      gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
    },
  };
}
