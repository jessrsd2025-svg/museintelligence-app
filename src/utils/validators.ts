import {
  CanonicalJsonError,
  parseStrictJsonFailClosed,
  stripCallerVerifiedFact,
} from './canonicalJson.ts';

export interface EnvelopeValidationResult {
  valid: boolean;
  errors: string[];
  triggers: string[];
  quarantined: boolean;
  note: string;
  verifiedFactStripped?: boolean;
  sanitizedInput?: string;
}

const REQUIRED_ENVELOPE_FIELDS = [
  'market_id',
  'provider_locator',
  'snapshot_timestamp_utc',
  'implied_probability_float',
  'liquidity_depth_usd',
  'epistemic_tag',
  'graph_mutation_authorized',
  'human_review_required',
  'source_id',
  'source_locator',
  'retrieval_timestamp',
] as const;

const ALLOWED_ENVELOPE_FIELDS = new Set<string>([
  ...REQUIRED_ENVELOPE_FIELDS,
  'confidence_weight',
  'tool_id',
]);

// PC-001 prohibited causal predicates (fail-closed — never downgrade to RELATED_TO)
const PROHIBITED_CAUSAL_PREDICATES: readonly string[] = [
  'CONTROLS',
  'OWNS',
  'FINANCES',
  ['EXECUTES', 'C2'].join('_'),
];

function isIsoDateTime(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim().length < 10) return false;
  const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
  if (!isoRegex.test(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

export function detectProhibitedCausalPredicate(rawText: string): string[] {
  const found: string[] = [];
  for (const predicate of PROHIBITED_CAUSAL_PREDICATES) {
    const pattern = new RegExp(`\\b${predicate}\\b`);
    if (pattern.test(rawText)) {
      found.push(predicate);
    }
  }
  return found;
}

export function validateMarketEnvelope(rawInput: string): EnvelopeValidationResult {
  const errors: string[] = [];
  const triggers: string[] = [];
  let quarantined = false;

  // Correction (1): PC-001 fail-closed check on raw input BEFORE any downstream JSON parsing or validation
  // (catches complete AND incomplete/malformed submissions immediately).
  const causalHits = detectProhibitedCausalPredicate(rawInput);
  if (causalHits.length > 0) {
    return {
      valid: false,
      errors: [
        `PC-001 fail-closed rejection: prohibited causal predicate(s) detected (${causalHits.join(', ')}). Rejected and quarantined before downstream processing — never downgraded to RELATED_TO.`,
      ],
      triggers: ['PROHIBITED_CAUSAL_RELATIONSHIP'],
      quarantined: true,
      note: 'PC-001 fail-closed abort before parsing. Nothing is published, traded, or written to the graph.',
    };
  }

  // Correction (2): Strip caller-supplied VERIFIED_FACT and quarantine attempt
  const vfStrip = stripCallerVerifiedFact(rawInput);
  const sanitizedInput = vfStrip.cleaned;
  if (vfStrip.stripped) {
    triggers.push('SILENT_EPISTEMIC_UPGRADE');
    quarantined = true;
    errors.push(
      `Caller-supplied VERIFIED_FACT stripped (${vfStrip.count} occurrence(s)) and quarantined — VERIFIED_FACT requires Human Supervisor sign-off at Gate E3.`
    );
  }

  // Correction (4): Fail-closed strict JSON parse rejecting NaN, Infinity, -Infinity, and duplicate keys
  let parsed: unknown;
  try {
    parsed = parseStrictJsonFailClosed(sanitizedInput);
  } catch (err) {
    if (err instanceof CanonicalJsonError) {
      if (
        err.code === 'REFUSED_DUPLICATE_JSON_KEY' ||
        err.code === 'REFUSED_NON_FINITE_NUMBER'
      ) {
        triggers.push(err.code);
        quarantined = true;
      }
      return {
        valid: false,
        errors: [...errors, `${err.code}: ${err.message}`],
        triggers: Array.from(new Set(triggers)),
        quarantined,
        verifiedFactStripped: vfStrip.stripped,
        sanitizedInput,
        note: 'Envelope validation failed closed (strict JSON parser). Nothing is published, traded, or written to the graph.',
      };
    }
    return {
      valid: false,
      errors: [...errors, `Not valid JSON: ${err instanceof Error ? err.message : String(err)}`],
      triggers: Array.from(new Set(triggers)),
      quarantined,
      verifiedFactStripped: vfStrip.stripped,
      sanitizedInput,
      note: 'Envelope validation is read-only. Nothing is published, traded, or written to the graph.',
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: [...errors, 'Envelope must be a JSON object.'],
      triggers: Array.from(new Set(triggers)),
      quarantined,
      verifiedFactStripped: vfStrip.stripped,
      sanitizedInput,
      note: 'Envelope validation is read-only. Nothing is published, traded, or written to the graph.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  // Provenance triad check -> INCOMPLETE_PROVENANCE
  const missingProvenance = ['source_id', 'source_locator', 'retrieval_timestamp'].filter(
    (k) => typeof obj[k] !== 'string' || (obj[k] as string).trim().length === 0
  );
  if (missingProvenance.length > 0) {
    triggers.push('INCOMPLETE_PROVENANCE');
    quarantined = true;
    errors.push(
      `INCOMPLETE_PROVENANCE: missing required provenance field(s): ${missingProvenance.join(', ')}.`
    );
  }

  // Required fields check
  for (const field of REQUIRED_ENVELOPE_FIELDS) {
    if (!(field in obj)) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // additionalProperties: false
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_ENVELOPE_FIELDS.has(key)) {
      errors.push(`Additional property not allowed by schema: ${key}`);
    }
  }

  // Field-level schema constraints
  for (const strField of ['market_id', 'provider_locator', 'source_id', 'source_locator'] as const) {
    if (strField in obj && (typeof obj[strField] !== 'string' || (obj[strField] as string).trim().length === 0)) {
      errors.push(`${strField} must be a non-empty string.`);
    }
  }

  for (const tsField of ['snapshot_timestamp_utc', 'retrieval_timestamp'] as const) {
    if (tsField in obj && !isIsoDateTime(obj[tsField])) {
      errors.push(`${tsField} must be a valid RFC 3339 / ISO-8601 UTC date-time string.`);
    }
  }

  if ('implied_probability_float' in obj) {
    const val = obj.implied_probability_float;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 1) {
      errors.push('implied_probability_float must be a finite number between 0.0 and 1.0.');
    }
  }

  if ('liquidity_depth_usd' in obj) {
    const val = obj.liquidity_depth_usd;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      errors.push('liquidity_depth_usd must be a finite non-negative number.');
    }
  }

  if ('epistemic_tag' in obj && obj.epistemic_tag !== 'SENTIMENT_ONLY') {
    triggers.push('MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE');
    quarantined = true;
    errors.push('epistemic_tag must equal "SENTIMENT_ONLY" (crowd sentiment snapshot, never event evidence).');
  }

  if ('graph_mutation_authorized' in obj && obj.graph_mutation_authorized !== false) {
    triggers.push('MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE');
    quarantined = true;
    errors.push('graph_mutation_authorized must be false (market envelopes never authorize graph mutations).');
  }

  if ('human_review_required' in obj && obj.human_review_required !== true) {
    triggers.push('SILENT_EPISTEMIC_UPGRADE');
    quarantined = true;
    errors.push('human_review_required must be true.');
  }

  if ('confidence_weight' in obj && obj.confidence_weight !== 0.0) {
    triggers.push('MARKET_SIGNAL_IS_NOT_EVENT_EVIDENCE');
    quarantined = true;
    errors.push('confidence_weight, when present, must equal 0.0.');
  }

  if ('tool_id' in obj && obj.tool_id !== 'TOOL-MKT-01') {
    errors.push('tool_id, when present, must equal "TOOL-MKT-01".');
  }

  const uniqueTriggers = Array.from(new Set(triggers));

  return {
    valid: errors.length === 0,
    errors,
    triggers: uniqueTriggers,
    quarantined,
    verifiedFactStripped: vfStrip.stripped,
    sanitizedInput,
    note:
      errors.length === 0
        ? 'Validated against templates/06_market_sentiment_envelope.json (SENTIMENT_ONLY, confidence_weight 0.0, graph_mutation_authorized false, human_review_required true). Read-only validation — nothing written.'
        : 'Validation failed (read-only). No graph mutation or publication occurred.',
  };
}

// =========================================================================
// TOOL-GH-01: Pin a tag or 40-hex commit SHA, refuse branch names, fetch at SHA
// =========================================================================

const HEX_40_REGEX = /^[0-9a-fA-F]{40}$/;
const REPO_SLUG_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const BLOCKED_BRANCH_NAMES = new Set([
  'main',
  'master',
  'develop',
  'dev',
  'staging',
  'production',
  'prod',
  'trunk',
  'head',
  'release',
  'nightly',
  'canary',
]);

export function validateRepoSlug(repo: string): string {
  const cleaned = repo.trim();
  if (!REPO_SLUG_REGEX.test(cleaned)) {
    throw new Error(`Invalid repository format "${repo}". Expected "owner/name".`);
  }
  return cleaned;
}

export function validateRefBeforePin(ref: string): { kind: 'sha' | 'tag'; ref: string } {
  const cleaned = ref.trim();
  if (!cleaned) {
    throw new Error('Ref is required (annotated/lightweight tag or 40-hex commit SHA).');
  }
  if (cleaned.startsWith('refs/heads/') || cleaned.startsWith('heads/')) {
    throw new Error(`Branch ref "${cleaned}" refused. commit_sha is the anchor; branch names are not.`);
  }
  if (BLOCKED_BRANCH_NAMES.has(cleaned.toLowerCase())) {
    throw new Error(`Branch name "${cleaned}" refused by TOOL-GH-01. Provide a tag or 40-hex commit SHA.`);
  }
  if (HEX_40_REGEX.test(cleaned)) {
    return { kind: 'sha', ref: cleaned.toLowerCase() };
  }
  if (cleaned.includes('..') || cleaned.includes(' ') || cleaned.startsWith('/')) {
    throw new Error(`Invalid ref "${cleaned}".`);
  }
  return { kind: 'tag', ref: cleaned };
}

export function validateFetchPath(filePath: string): string {
  const cleaned = filePath.trim().replace(/^\/+/, '');
  if (!cleaned) return '';
  if (cleaned.includes('..') || cleaned.includes('\\') || cleaned.startsWith('.git/')) {
    throw new Error(`Unsafe file path "${filePath}" refused.`);
  }
  return cleaned;
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(
      'Web Crypto API (crypto.subtle) is unavailable in this context. Open over HTTPS or localhost.'
    );
  }
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface GitHubPinFetchResult {
  repo: string;
  inputRef: string;
  pinnedSha: string;
  path?: string;
  bytes?: number;
  sha256?: string;
  contentPreview?: string;
}

export async function pinAndFetchGitHub(
  repoInput: string,
  refInput: string,
  pathInput?: string
): Promise<GitHubPinFetchResult> {
  const repo = validateRepoSlug(repoInput);
  const parsedRef = validateRefBeforePin(refInput);
  const safePath = pathInput ? validateFetchPath(pathInput) : '';

  let pinnedSha: string;

  if (parsedRef.kind === 'sha') {
    // Verify commit exists via GitHub API
    const verifyResp = await fetch(`https://api.github.com/repos/${repo}/commits/${parsedRef.ref}`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!verifyResp.ok) {
      throw new Error(`Could not verify commit SHA ${parsedRef.ref} in ${repo} (HTTP ${verifyResp.status}).`);
    }
    const commitJson = (await verifyResp.json()) as { sha?: string };
    pinnedSha = (commitJson.sha || parsedRef.ref).toLowerCase();
  } else {
    // Resolve TAG ONLY (never /git/ref/heads/*) so branch names are impossible to resolve
    const tagResp = await fetch(
      `https://api.github.com/repos/${repo}/git/ref/tags/${encodeURIComponent(parsedRef.ref)}`,
      { headers: { Accept: 'application/vnd.github+json' } }
    );
    if (!tagResp.ok) {
      throw new Error(
        `Tag "${parsedRef.ref}" not found in ${repo} (HTTP ${tagResp.status}). Branch names are refused — supply an existing tag or 40-hex commit SHA.`
      );
    }
    const tagData = (await tagResp.json()) as {
      object?: { type?: string; sha?: string; url?: string };
    };
    const obj = tagData.object;
    if (!obj?.sha) {
      throw new Error(`Malformed tag response for ${repo}@${parsedRef.ref}.`);
    }
    if (obj.type === 'tag' && obj.url) {
      // Peel annotated tag to underlying commit SHA
      const peeledResp = await fetch(obj.url, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!peeledResp.ok) {
        throw new Error(`Failed to peel annotated tag ${parsedRef.ref} (HTTP ${peeledResp.status}).`);
      }
      const peeled = (await peeledResp.json()) as { object?: { sha?: string } };
      if (!peeled.object?.sha || !HEX_40_REGEX.test(peeled.object.sha)) {
        throw new Error(`Annotated tag ${parsedRef.ref} did not resolve to a 40-hex commit SHA.`);
      }
      pinnedSha = peeled.object.sha.toLowerCase();
    } else if (HEX_40_REGEX.test(obj.sha)) {
      pinnedSha = obj.sha.toLowerCase();
    } else {
      throw new Error(`Ref ${parsedRef.ref} did not resolve to a valid commit SHA.`);
    }
  }

  const result: GitHubPinFetchResult = {
    repo,
    inputRef: parsedRef.ref,
    pinnedSha,
  };

  if (safePath) {
    const encodedPath = safePath
      .split('/')
      .map((s) => encodeURIComponent(s))
      .join('/');
    const rawUrl = `https://raw.githubusercontent.com/${repo}/${pinnedSha}/${encodedPath}`;
    const fileResp = await fetch(rawUrl);
    if (!fileResp.ok) {
      throw new Error(`Failed to fetch ${safePath} at pinned SHA ${pinnedSha} (HTTP ${fileResp.status}).`);
    }
    const buf = new Uint8Array(await fileResp.arrayBuffer());
    const digest = await sha256Hex(buf);
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    result.path = safePath;
    result.bytes = buf.byteLength;
    result.sha256 = digest;
    result.contentPreview = decoded.length > 4000 ? `${decoded.slice(0, 4000)}\n… (truncated preview)` : decoded;
  }

  return result;
}

export interface SelfTestCheck {
  name: string;
  passed: boolean;
  detail: string;
}

export async function runOfflineGitHubSelfTest(): Promise<{ exitCode: number; checks: SelfTestCheck[] }> {
  const checks: SelfTestCheck[] = [];

  // 1. Refuse floating branch names
  try {
    validateRefBeforePin('main');
    checks.push({ name: 'Refuse floating branch "main"', passed: false, detail: 'Expected refusal' });
  } catch (e) {
    checks.push({
      name: 'Refuse floating branch "main"',
      passed: true,
      detail: e instanceof Error ? e.message : String(e),
    });
  }

  // 2. Refuse refs/heads/*
  try {
    validateRefBeforePin('refs/heads/feature');
    checks.push({ name: 'Refuse refs/heads/* ref', passed: false, detail: 'Expected refusal' });
  } catch (e) {
    checks.push({
      name: 'Refuse refs/heads/* ref',
      passed: true,
      detail: e instanceof Error ? e.message : String(e),
    });
  }

  // 3. Accept valid 40-hex commit SHA
  try {
    const r = validateRefBeforePin('1548339638ef88b1cb6ad501dc661d4d936587a9');
    checks.push({
      name: 'Accept 40-hex commit SHA',
      passed: r.kind === 'sha',
      detail: `Accepted SHA ${r.ref.slice(0, 12)}…`,
    });
  } catch (e) {
    checks.push({ name: 'Accept 40-hex commit SHA', passed: false, detail: String(e) });
  }

  // 4. Refuse path traversal
  try {
    validateFetchPath('../etc/passwd');
    checks.push({ name: 'Refuse path traversal (..)', passed: false, detail: 'Expected refusal' });
  } catch (e) {
    checks.push({
      name: 'Refuse path traversal (..)',
      passed: true,
      detail: e instanceof Error ? e.message : String(e),
    });
  }

  // 5. Deterministic SHA-256 verification
  const digest = await sha256Hex(new TextEncoder().encode('museintelligence-tool-gh-01'));
  const expected = '8deca6dbfb54af6a51c5cbfb2d6aeedbdc736ec044d170111245cf56a36563a2';
  const validHex = digest === expected;
  checks.push({
    name: 'SHA-256 content digest check',
    passed: validHex,
    detail: `SHA-256=${digest.slice(0, 16)}…`,
  });

  const allPassed = checks.every((c) => c.passed);
  return { exitCode: allPassed ? 0 : 1, checks };
}
