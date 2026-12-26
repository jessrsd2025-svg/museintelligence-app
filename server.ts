import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  ALLOWED_MODELS_BY_PROVIDER,
  buildDelimitedPromptPayload,
  CANONICAL_PROVENANCE_LABEL,
  canonicalizePromptContextRFC8785,
  evaluatePromptDispatchGuard,
  GENERATED_OUTPUT_LABEL,
  MAX_CANONICAL_HITS,
  MAX_PROMPT_CHARS,
  MAX_STAGED_EXCERPT_CHARS,
  MAX_STAGED_HITS,
  MAX_TOTAL_STAGED_CONTEXT_CHARS,
  type PromptProvider,
  sanitizePromptDispatchInputs,
  scanPromptDispatchPC001,
  scanRawTextPC001,
} from './src/utils/promptRetrieval.ts';
import {
  CanonicalJsonError,
  canonicalizeJsonRFC8785,
  parseStrictJsonFailClosed,
} from './src/utils/canonicalJson.ts';
import {
  assertNotVeritasSourceIdentity,
  type BoundaryOperation,
  type BoundaryZone,
  enforceBoundaryOperation,
  evaluatePreflightShadowSync,
  VERITAS_NATIVE_MCP_STATUS,
} from './src/utils/coordinationRuntime.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from './src/utils/stagedFiles.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';
const OPENAI_ORIGIN = 'https://api.openai.com';
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;
const SAFE_CODE_REGEX = /^[A-Za-z0-9_.-]{1,64}$/;

// Ephemeral per-process session token for browser same-origin POST /api/prompt-dispatch
const EPHEMERAL_PROMPT_SESSION_TOKEN = randomBytes(32).toString('hex');

function injectPromptSessionMeta(html: string): string {
  const metaTag = `<meta name="muse-prompt-session" content="${EPHEMERAL_PROMPT_SESSION_TOKEN}" />`;
  if (html.includes('</head>')) {
    return html.replace('</head>', `  ${metaTag}\n</head>`);
  }
  return `${metaTag}\n${html}`;
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function sanitizeSafeCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return SAFE_CODE_REGEX.test(trimmed) ? trimmed : null;
}

function extractOpenAIText(data: Record<string, unknown>): string {
  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  const output = data.output;
  if (!Array.isArray(output)) return '';
  const chunks: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== 'object') continue;
    const content = (item as { content?: unknown }).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== 'object') continue;
      const text = (part as { text?: unknown }).text;
      if (typeof text === 'string' && text.trim()) {
        chunks.push(text.trim());
      }
    }
  }
  return chunks.join('\n').trim();
}

function extractGeminiText(data: Record<string, unknown>): string {
  const candidates = data.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return '';
  const first = candidates[0] as { content?: { parts?: unknown[] } };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return '';
  const chunks: string[] = [];
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    const text = (part as { text?: unknown }).text;
    if (typeof text === 'string' && text.trim()) {
      chunks.push(text.trim());
    }
  }
  return chunks.join('\n').trim();
}

async function fetchSingleProviderJson(
  urlString: string,
  expectedOrigin: string,
  headers: Record<string, string>,
  bodyObj: Record<string, unknown>,
  timeoutMs: number
): Promise<{
  ok: boolean;
  utc_timestamp: string;
  http_status: number | null;
  request_id: string | null;
  error_code: string | null;
  data?: Record<string, unknown>;
}> {
  const utc = new Date().toISOString();
  const url = new URL(urlString);
  if (url.origin !== expectedOrigin || url.search !== '') {
    return {
      ok: false,
      utc_timestamp: utc,
      http_status: null,
      request_id: null,
      error_code: 'INVALID_ENDPOINT',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let resp: Response;
  try {
    resp = await globalThis.fetch(url.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      redirect: 'manual',
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      utc_timestamp: utc,
      http_status: null,
      request_id: null,
      error_code: err instanceof Error && err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
    };
  } finally {
    clearTimeout(timer);
  }

  const requestId =
    resp.headers.get('x-request-id') ||
    resp.headers.get('openai-request-id') ||
    resp.headers.get('x-goog-request-id') ||
    null;

  if (resp.type === 'opaqueredirect' || (resp.status >= 300 && resp.status < 400)) {
    return {
      ok: false,
      utc_timestamp: utc,
      http_status: resp.status,
      request_id: requestId,
      error_code: 'REDIRECT_REJECTED',
    };
  }

  let parsed: unknown;
  try {
    parsed = await resp.json();
  } catch {
    return {
      ok: false,
      utc_timestamp: utc,
      http_status: resp.status,
      request_id: requestId,
      error_code: 'INVALID_JSON',
    };
  }

  if (resp.status !== 200 || !parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const errObj = (parsed as { error?: { code?: unknown; status?: unknown; type?: unknown } })
      ?.error;
    const errorCode =
      sanitizeSafeCode(errObj?.code) ||
      sanitizeSafeCode(errObj?.status) ||
      sanitizeSafeCode(errObj?.type) ||
      'HTTP_NON_200';
    return {
      ok: false,
      utc_timestamp: utc,
      http_status: resp.status,
      request_id: requestId,
      error_code: errorCode,
    };
  }

  return {
    ok: true,
    utc_timestamp: utc,
    http_status: resp.status,
    request_id: requestId,
    error_code: null,
    data: parsed as Record<string, unknown>,
  };
}


async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // Guarded Prompt Window server-side provider dispatch (Step 2 — main process secrets only).
  // Enforces same-origin + custom header + server-issued ephemeral session token (401/403),
  // PC-001 fail-closed scan BEFORE provider call (422), strict model allowlist, zero canonical writes.
  let promptDispatchInFlight = false;

  app.post('/api/prompt-dispatch', express.text({ type: '*/*', limit: '64kb' }), async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    const getSingleHeader = (name: string): string | undefined => {
      const val = req.headers[name];
      return Array.isArray(val) ? val[0] : val;
    };

    const guard = evaluatePromptDispatchGuard({
      originHeader: getSingleHeader('origin'),
      refererHeader: getSingleHeader('referer'),
      hostHeader: getSingleHeader('host'),
      forwardedHostHeader: getSingleHeader('x-forwarded-host'),
      requestedWithHeader: getSingleHeader('x-requested-with'),
      providedToken: getSingleHeader('x-muse-prompt-token'),
      expectedToken: EPHEMERAL_PROMPT_SESSION_TOKEN,
    });

    if (!guard.ok) {
      res.status(guard.status).json({
        status: 'HOLD',
        reason_code: guard.reason_code,
        provider_called: false,
      });
      return;
    }

    if (promptDispatchInFlight) {
      res.status(429).json({
        status: 'HOLD',
        reason_code: 'PROMPT_DISPATCH_ALREADY_IN_FLIGHT',
        provider_called: false,
      });
      return;
    }

    // Correction (1): Run PC-001 fail-closed scan on RAW body FIRST (before JSON parse
    // or incomplete-field 400 checks) so even incomplete/malformed submissions abort 422.
    const rawBody = typeof req.body === 'string' ? req.body : '';
    const rawPc001 = scanRawTextPC001(rawBody);
    if (!rawPc001.ok) {
      res.status(422).json({
        status: 'HOLD',
        reason_code: rawPc001.reason_code,
        quarantined: true,
        prohibited_predicates: rawPc001.prohibited_predicates,
        locations: rawPc001.locations,
        message: rawPc001.message,
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    // Correction (4): Fail-closed strict JSON parse BEFORE any downstream processing or hashing
    // (rejects NaN, Infinity, -Infinity, numeric overflow, and duplicate keys at any depth).
    let parsedRaw: unknown;
    try {
      parsedRaw = parseStrictJsonFailClosed(rawBody);
    } catch (err) {
      const code = err instanceof CanonicalJsonError ? err.code : 'REFUSED_INVALID_JSON';
      res.status(400).json({
        status: 'HOLD',
        reason_code: code,
        quarantined:
          code === 'REFUSED_DUPLICATE_JSON_KEY' || code === 'REFUSED_NON_FINITE_NUMBER',
        message: err instanceof Error ? err.message : 'Invalid JSON payload.',
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    const body =
      parsedRaw && typeof parsedRaw === 'object' && !Array.isArray(parsedRaw)
        ? (parsedRaw as Record<string, unknown>)
        : null;

    if (!body) {
      res.status(400).json({
        status: 'HOLD',
        reason_code: 'INVALID_PROMPT_PAYLOAD',
        provider_called: false,
      });
      return;
    }

    // Step 4 executable runtime guard: SVG MCP READ-only above boundary / staged WRITE below boundary
    const requestedBoundaryZone: BoundaryZone =
      body.boundary_zone === 'ABOVE_BOUNDARY_SVG_MCP' ||
      body.boundary_zone === 'BELOW_BOUNDARY_STAGED_LOCAL'
        ? body.boundary_zone
        : 'ABOVE_BOUNDARY_SVG_MCP';
    const requestedBoundaryOp: BoundaryOperation =
      body.boundary_operation === 'READ' ||
      body.boundary_operation === 'STAGED_WRITE' ||
      body.boundary_operation === 'WRITE' ||
      body.boundary_operation === 'MUTATE' ||
      body.boundary_operation === 'DELETE'
        ? body.boundary_operation
        : 'READ';
    const boundaryCheck = enforceBoundaryOperation({
      zone: requestedBoundaryZone,
      operation: requestedBoundaryOp,
      target:
        typeof body.boundary_target === 'string' && body.boundary_target.trim()
          ? body.boundary_target.trim().slice(0, 160)
          : 'prompt_dispatch_canonical_read',
    });
    if (!boundaryCheck.ok) {
      res.status(403).json({
        status: 'HOLD',
        reason_code: boundaryCheck.reason_code,
        quarantined: boundaryCheck.quarantined,
        message: boundaryCheck.message,
        boundary_zone: boundaryCheck.zone,
        boundary_operation: boundaryCheck.operation,
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    // Step 4 executable runtime guard: Digital twins are preflight shadows, NEVER signers
    const twinObj =
      body.digital_twin && typeof body.digital_twin === 'object' && !Array.isArray(body.digital_twin)
        ? (body.digital_twin as Record<string, unknown>)
        : null;
    if (
      body.request_signature === true ||
      body.claim_signer_authority === true ||
      twinObj?.request_signature === true ||
      twinObj?.claim_signer_authority === true
    ) {
      res.status(403).json({
        status: 'HOLD',
        reason_code: 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED',
        role: 'PREFLIGHT_SHADOW',
        can_sign: false,
        gate_e3_authority: false,
        quarantined: true,
        message:
          'Fail-closed refusal: digital twins are preflight shadows only and never signers or Gate E3 authorities.',
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    // Step 4 executable runtime guard: Veritas native MCP is NOT source identity (UNVERIFIED, not simulated)
    const topVeritasGuard = assertNotVeritasSourceIdentity({
      source_id: typeof body.source_id === 'string' ? body.source_id : null,
      source_locator: typeof body.source_locator === 'string' ? body.source_locator : null,
      claimed_veritas_source_identity: body.claimed_veritas_source_identity === true,
    });
    if (!topVeritasGuard.ok) {
      res.status(403).json({
        status: 'HOLD',
        reason_code: topVeritasGuard.reason_code,
        veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
        veritas_is_source_identity: false,
        simulated: false,
        quarantined: true,
        message: topVeritasGuard.message,
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    const promptText = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const provider = body.provider === 'gemini' || body.provider === 'openai' ? (body.provider as PromptProvider) : null;
    const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';

    if (
      !promptText ||
      promptText.length > MAX_PROMPT_CHARS ||
      !provider ||
      !ALLOWED_MODELS_BY_PROVIDER[provider].includes(requestedModel)
    ) {
      res.status(400).json({
        status: 'HOLD',
        reason_code: 'INVALID_PROMPT_PARAMETERS',
        provider_called: false,
      });
      return;
    }

    const rawCanonical = Array.isArray(body.canonical_hits) ? body.canonical_hits : [];
    const rawStaged = Array.isArray(body.staged_hits) ? body.staged_hits : [];

    if (rawCanonical.length > MAX_CANONICAL_HITS || rawStaged.length > MAX_STAGED_HITS) {
      res.status(400).json({
        status: 'HOLD',
        reason_code: 'CONTEXT_LIMIT_EXCEEDED',
        provider_called: false,
      });
      return;
    }

    const canonicalHits = rawCanonical
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id.slice(0, 200) : '',
        title: typeof item.title === 'string' ? item.title.slice(0, 300) : '',
        repoFullName: typeof item.repoFullName === 'string' ? item.repoFullName.slice(0, 120) : '',
        commitSha: typeof item.commitSha === 'string' ? item.commitSha.slice(0, 40) : '',
        path: typeof item.path === 'string' ? item.path.slice(0, 260) : '',
        sourceId: typeof item.sourceId === 'string' ? item.sourceId.slice(0, 120) : null,
        date: typeof item.date === 'string' ? item.date.slice(0, 32) : null,
        excerpt: typeof item.excerpt === 'string' ? item.excerpt.slice(0, 600) : '',
      }));

    let totalStagedChars = 0;
    const stagedHits: Array<{
      id: string;
      source_id: string;
      source_locator: string;
      filename: string;
      sha256: string;
      stagedAt: string;
      bytes: number;
      excerpt: string;
    }> = [];

    for (const rawItem of rawStaged) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        res.status(400).json({
          status: 'HOLD',
          reason_code: 'INVALID_STAGED_CONTEXT_ITEM',
          provider_called: false,
        });
        return;
      }
      const item = rawItem as Record<string, unknown>;
      const filename = typeof item.filename === 'string' ? item.filename.trim().slice(0, 120) : '';
      const sha256 = typeof item.sha256 === 'string' ? item.sha256.trim().toLowerCase() : '';
      const stagedAt = typeof item.stagedAt === 'string' ? item.stagedAt.trim().slice(0, 64) : '';
      const sourceId = typeof item.source_id === 'string' ? item.source_id.trim().slice(0, 64) : '';
      const sourceLocator =
        typeof item.source_locator === 'string' ? item.source_locator.trim().slice(0, 200) : '';
      const excerpt =
        typeof item.excerpt === 'string' ? item.excerpt.slice(0, MAX_STAGED_EXCERPT_CHARS) : '';
      const bytes = typeof item.bytes === 'number' && Number.isFinite(item.bytes) && item.bytes >= 0 ? item.bytes : 0;

      if (!filename || !SHA256_HEX_REGEX.test(sha256) || !stagedAt) {
        res.status(400).json({
          status: 'HOLD',
          reason_code: 'INVALID_STAGED_PROVENANCE',
          provider_called: false,
        });
        return;
      }

      totalStagedChars += excerpt.length;
      if (totalStagedChars > MAX_TOTAL_STAGED_CONTEXT_CHARS) {
        res.status(400).json({
          status: 'HOLD',
          reason_code: 'STAGED_CONTEXT_SIZE_EXCEEDED',
          provider_called: false,
        });
        return;
      }

      stagedHits.push({
        id: typeof item.id === 'string' ? item.id.slice(0, 200) : `staged:${sha256.slice(0, 16)}:${filename}`,
        source_id: sourceId || `STAGED-${sha256.slice(0, 12).toUpperCase()}`,
        source_locator: sourceLocator || `staged://local/${filename}`,
        filename,
        sha256,
        stagedAt,
        bytes,
        excerpt,
      });
    }

    // Server-side PC-001 fail-closed gate BEFORE any outbound provider call
    const pc001 = scanPromptDispatchPC001({
      prompt: promptText,
      canonical_hits: canonicalHits,
      staged_hits: stagedHits,
    });
    if (!pc001.ok) {
      res.status(422).json({
        status: 'HOLD',
        reason_code: pc001.reason_code,
        quarantined: true,
        prohibited_predicates: pc001.prohibited_predicates,
        locations: pc001.locations,
        message: pc001.message,
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    // Step 4 executable guard: reject Veritas native MCP claimed as source identity in any ref
    for (const cRef of canonicalHits) {
      const vg = assertNotVeritasSourceIdentity({
        source_id: cRef.sourceId,
        source_locator: cRef.path,
      });
      if (!vg.ok) {
        res.status(403).json({
          status: 'HOLD',
          reason_code: vg.reason_code,
          veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
          veritas_is_source_identity: false,
          simulated: false,
          quarantined: true,
          message: vg.message,
          provider_called: false,
          canonical_writes: 0,
        });
        return;
      }
    }
    for (const sRef of stagedHits) {
      const vg = assertNotVeritasSourceIdentity({
        source_id: sRef.source_id,
        source_locator: sRef.source_locator,
      });
      if (!vg.ok) {
        res.status(403).json({
          status: 'HOLD',
          reason_code: vg.reason_code,
          veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
          veritas_is_source_identity: false,
          simulated: false,
          quarantined: true,
          message: vg.message,
          provider_called: false,
          canonical_writes: 0,
        });
        return;
      }
    }

    // Correction (2): Strip caller-supplied VERIFIED_FACT across prompt + attached hits
    // and emit quarantine event records (Gate E3 required for any VERIFIED_FACT).
    const sanitized = sanitizePromptDispatchInputs({
      prompt: promptText,
      canonical_hits: canonicalHits,
      staged_hits: stagedHits,
    });
    const serverPreflightShadow = evaluatePreflightShadowSync(
      {
        twin_id: 'SERVER-DISPATCH-PREFLIGHT-SHADOW',
        prompt: sanitized.prompt,
        canonical_ref_ids: sanitized.canonical_hits.map((c) => c.id),
        staged_ref_digests: sanitized.staged_hits.map((s) => ({
          filename: s.filename,
          sha256: s.sha256,
        })),
        boundary_zone: boundaryCheck.zone,
        boundary_operation: boundaryCheck.operation,
      },
      sha256Text
    );
    const quarantineEvents = sanitized.verified_fact_stripped
      ? [
          {
            code: 'STRIPPED_CALLER_VERIFIED_FACT',
            count: sanitized.stripped_count,
            locations: sanitized.stripped_locations,
            note: 'Caller-supplied VERIFIED_FACT stripped before provider dispatch (Gate E3 required).',
          },
        ]
      : [];

    const providerKey =
      provider === 'gemini'
        ? (process.env.GEMINI_API_KEY || '').trim()
        : (process.env.OPENAI_API_KEY || '').trim();

    if (!providerKey) {
      res.status(503).json({
        status: 'HOLD',
        reason_code: 'MISSING_PROVIDER_CREDENTIAL',
        provider,
        provider_called: false,
        canonical_writes: 0,
      });
      return;
    }

    promptDispatchInFlight = true;
    try {
      const dispatchId = `PROMPT-${randomUUID()}`;
      const { systemInstruction, assembledUserPrompt } = buildDelimitedPromptPayload({
        prompt: sanitized.prompt,
        canonical_hits: sanitized.canonical_hits,
        staged_hits: sanitized.staged_hits,
      });

      // Correction (3): Deterministic RFC 8785 (JCS) canonical JSON hashing
      const promptSha256 = sha256Text(sanitized.prompt);
      const canonicalContextJson = canonicalizePromptContextRFC8785(
        sanitized.canonical_hits,
        sanitized.staged_hits
      );
      const contextSha256 = sha256Text(canonicalContextJson);
      const assembledInputSha256 = sha256Text(`${systemInstruction}\n\n${assembledUserPrompt}`);
      const safeNum = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? v : null;

      let outputText = '';
      let modelId: string | null = null;
      let responseId: string | null = null;
      let finishReason: string | null = null;
      let usageMetadata: Record<string, number | null> | null = null;
      let callUtc = new Date().toISOString();
      let httpStatus: number | null = null;
      let requestId: string | null = null;

      if (provider === 'gemini') {
        const resp = await fetchSingleProviderJson(
          `${GEMINI_ORIGIN}/v1beta/models/${encodeURIComponent(requestedModel)}:generateContent`,
          GEMINI_ORIGIN,
          {
            'Content-Type': 'application/json',
            'x-goog-api-key': providerKey,
          },
          {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: assembledUserPrompt }] }],
            generationConfig: { temperature: 0, maxOutputTokens: 2048 },
          },
          45_000
        );
        callUtc = resp.utc_timestamp;
        httpStatus = resp.http_status;
        requestId = resp.request_id;

        if (!resp.ok || !resp.data) {
          res.status(502).json({
            status: 'HOLD',
            dispatch_id: dispatchId,
            reason_code: `GEMINI_${resp.error_code || 'DISPATCH_FAILED'}`,
            provider,
            requested_model: requestedModel,
            utc_timestamp: callUtc,
            http_status: httpStatus,
            request_id: requestId,
            canonical_writes: 0,
          });
          return;
        }

        outputText = extractGeminiText(resp.data);
        modelId = typeof resp.data.modelVersion === 'string' ? resp.data.modelVersion : null;
        responseId = typeof resp.data.responseId === 'string' ? resp.data.responseId : null;
        const candidates = Array.isArray(resp.data.candidates) ? resp.data.candidates : [];
        finishReason = sanitizeSafeCode(
          (candidates[0] as { finishReason?: unknown } | undefined)?.finishReason
        );
        const rawUsage =
          resp.data.usageMetadata &&
          typeof resp.data.usageMetadata === 'object' &&
          !Array.isArray(resp.data.usageMetadata)
            ? (resp.data.usageMetadata as Record<string, unknown>)
            : null;
        usageMetadata = rawUsage
          ? {
              promptTokenCount: safeNum(rawUsage.promptTokenCount),
              candidatesTokenCount: safeNum(rawUsage.candidatesTokenCount),
              thoughtsTokenCount: safeNum(rawUsage.thoughtsTokenCount),
              totalTokenCount: safeNum(rawUsage.totalTokenCount),
            }
          : null;
      } else {
        const resp = await fetchSingleProviderJson(
          `${OPENAI_ORIGIN}/v1/responses`,
          OPENAI_ORIGIN,
          {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${providerKey}`,
          },
          {
            model: requestedModel,
            instructions: systemInstruction,
            input: assembledUserPrompt,
            store: false,
            max_output_tokens: 1024,
            temperature: 0,
          },
          45_000
        );
        callUtc = resp.utc_timestamp;
        httpStatus = resp.http_status;
        requestId = resp.request_id;

        if (!resp.ok || !resp.data) {
          res.status(502).json({
            status: 'HOLD',
            dispatch_id: dispatchId,
            reason_code: `OPENAI_${resp.error_code || 'DISPATCH_FAILED'}`,
            provider,
            requested_model: requestedModel,
            utc_timestamp: callUtc,
            http_status: httpStatus,
            request_id: requestId,
            canonical_writes: 0,
          });
          return;
        }

        outputText = extractOpenAIText(resp.data);
        modelId = typeof resp.data.model === 'string' ? resp.data.model : null;
        responseId = typeof resp.data.id === 'string' ? resp.data.id : null;
        finishReason = sanitizeSafeCode(resp.data.status);
        const rawUsage =
          resp.data.usage &&
          typeof resp.data.usage === 'object' &&
          !Array.isArray(resp.data.usage)
            ? (resp.data.usage as Record<string, unknown>)
            : null;
        usageMetadata = rawUsage
          ? {
              input_tokens: safeNum(rawUsage.input_tokens),
              output_tokens: safeNum(rawUsage.output_tokens),
              total_tokens: safeNum(rawUsage.total_tokens),
            }
          : null;
      }

      if (!outputText) {
        res.status(502).json({
          status: 'HOLD',
          dispatch_id: dispatchId,
          reason_code: `${provider.toUpperCase()}_EMPTY_OUTPUT`,
          provider,
          requested_model: requestedModel,
          model_id: modelId,
          response_id: responseId,
          finish_reason: finishReason,
          usage_metadata: usageMetadata,
          utc_timestamp: callUtc,
          http_status: httpStatus,
          request_id: requestId,
          canonical_writes: 0,
        });
        return;
      }

      const outputSha256 = sha256Text(outputText);
      const coreReceipt = {
        canonicalization: 'RFC8785' as const,
        dispatch_id: dispatchId,
        utc_timestamp: callUtc,
        provider,
        requested_model: requestedModel,
        model_id: modelId,
        http_status: httpStatus,
        request_id: requestId,
        response_id: responseId,
        finish_reason: finishReason,
        usage_metadata: usageMetadata,
        prompt_sha256: promptSha256,
        context_sha256: contextSha256,
        assembled_input_sha256: assembledInputSha256,
        output_sha256: outputSha256,
      };
      const receiptCanonicalSha256 = sha256Text(canonicalizeJsonRFC8785(coreReceipt));

      res.status(200).json({
        status: 'PASS',
        output_label: GENERATED_OUTPUT_LABEL,
        epistemic_tag: 'GENERATED_ANALYSIS',
        output_text: outputText,
        canonical_writes: 0,
        verified_fact_stripped: sanitized.verified_fact_stripped,
        quarantine_events: quarantineEvents,
        receipt: {
          ...coreReceipt,
          receipt_canonical_sha256: receiptCanonicalSha256,
        },
        boundary_attestation: {
          above_boundary_svg_mcp: 'READ_ONLY',
          below_boundary_staged_local: 'STAGED_WRITE_CLIENT_INDEXEDDB_ONLY',
          evaluated_zone: boundaryCheck.zone,
          evaluated_operation: boundaryCheck.operation,
          canonical_writes: 0,
        },
        veritas_identity_guard: {
          veritas_native_mcp_status: VERITAS_NATIVE_MCP_STATUS,
          veritas_is_source_identity: false,
          simulated: false,
        },
        preflight_shadow: {
          twin_id: serverPreflightShadow.twin_id,
          role: serverPreflightShadow.role,
          can_sign: serverPreflightShadow.can_sign,
          gate_e3_authority: serverPreflightShadow.gate_e3_authority,
          canonicalization: serverPreflightShadow.canonicalization,
          shadow_canonical_sha256: serverPreflightShadow.shadow_canonical_sha256 || null,
        },
        provenance: {
          canonical_refs: sanitized.canonical_hits.map((c) => ({
            provenance_label: CANONICAL_PROVENANCE_LABEL,
            epistemic_tag: 'SOURCE_REPORTED',
            id: c.id,
            title: c.title,
            repoFullName: c.repoFullName,
            commitSha: c.commitSha,
            path: c.path,
            sourceId: c.sourceId,
          })),
          staged_refs: sanitized.staged_hits.map((s) => ({
            provenance_label: STAGED_LOCAL_LABEL,
            epistemic_tag: STAGED_EPISTEMIC_TAG,
            id: s.id,
            source_id: s.source_id,
            source_locator: s.source_locator,
            filename: s.filename,
            sha256: s.sha256,
            stagedAt: s.stagedAt,
            bytes: s.bytes,
          })),
        },
        holds: {
          instruction_parity: 'HOLD',
          mcp_acceptance: 'HOLD',
          release: 'HOLD',
          gate_e3: 'DEFERRED_NEO4J_MCP_NODE',
        },
      });
    } finally {
      promptDispatchInFlight = false;
    }
  });

  app.all('/api/prompt-dispatch', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(401).json({
      status: 'HOLD',
      reason_code: 'UNAUTHORIZED_METHOD_OR_TOKEN',
      provider_called: false,
    });
  });

  app.use((req, res, next) => {
    if (req.url === '/manifest.json') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    }
    next();
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve('dist');
    const distIndexHtml = readFileSync(path.join(distDir, 'index.html'), 'utf8');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/__internal/')) {
        res.status(404).json({ status: 'HOLD', reason_code: 'NOT_FOUND' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(injectPromptSessionMeta(distIndexHtml));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/__internal/')) {
        res.status(404).json({ status: 'HOLD', reason_code: 'NOT_FOUND' });
        return;
      }
      try {
        const rawHtml = readFileSync(path.resolve('index.html'), 'utf8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.status(200).send(injectPromptSessionMeta(transformed));
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[MuseIntelligence] Server listening on http://${HOST}:${PORT} (pid=${process.pid})`);
  });
}

startServer().catch(() => {
  process.exit(1);
});
