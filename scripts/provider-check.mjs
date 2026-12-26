#!/usr/bin/env node
/**
 * MuseIntelligence Preview-Only Automated Operator Check (Node CLI)
 * Authorization: AEQ-RT-20261222-003
 *
 * Verifies live Python code-execution capability on Gemini (generateContent + codeExecution)
 * followed by OpenAI (Responses API + code_interpreter auto container) using a single
 * synthetic challenge bound to a fresh UUID nonce, operator-supplied 40-hex base SHA,
 * and SHA-256 of both candidate script files together.
 *
 * Strictly zero external dependencies (Node built-ins only), no redirects, no retries,
 * fail-closed to HOLD, never prints credentials or raw provider errors.
 * A PASS verifies provider execution only; instruction parity, MCP acceptance, and release remain HOLD.
 */

import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const CANDIDATE_SCRIPT_FILES = Object.freeze([
  join(SCRIPT_DIR, 'provider-check.mjs'),
  join(SCRIPT_DIR, 'provider-check.test.mjs'),
]);

const BASE_SHA_REGEX = /^[0-9a-f]{40}$/i;
const MODEL_ID_REGEX = /^[A-Za-z0-9._:-]{1,128}$/;
const CHALLENGE_SAFE_REGEX = /^[A-Za-z0-9:_-]+$/;
const DEFAULT_TIMEOUT_MS = 45_000;
const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 120_000;

const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';
const OPENAI_ORIGIN = 'https://api.openai.com';

const STANDARD_HOLDS = Object.freeze({
  instruction_parity: 'HOLD',
  mcp_acceptance: 'HOLD',
  release: 'HOLD',
});

export function normalizeCode(code) {
  return String(code).replace(/\r\n/g, '\n').trim();
}

export function computeScriptsDigest(filePaths = CANDIDATE_SCRIPT_FILES) {
  if (!Array.isArray(filePaths) || filePaths.length !== 2) {
    throw new Error('SCRIPT_FILES_INVALID');
  }
  const hash = createHash('sha256');
  for (const filePath of filePaths) {
    const content = readFileSync(filePath);
    const label = filePath.split(/[\\/]/).pop() || 'script';
    hash.update(label, 'utf8');
    hash.update('\0', 'utf8');
    hash.update(content);
    hash.update('\0', 'utf8');
  }
  return hash.digest('hex');
}

export function buildSyntheticChallenge({ nonce, baseSha, scriptDigest }) {
  const challenge = `AEQ-PROVIDER-CHECK:${nonce}:${baseSha}:${scriptDigest}`;
  if (!CHALLENGE_SAFE_REGEX.test(challenge)) {
    throw new Error('CHALLENGE_FORMAT_INVALID');
  }
  const expectedDigest = createHash('sha256').update(challenge, 'utf8').digest('hex');
  const pythonCode = [
    'import hashlib',
    `print(hashlib.sha256(b"${challenge}").hexdigest())`,
  ].join('\n');
  return { challenge, expectedDigest, pythonCode };
}

export function parseCliArgs(argv) {
  const parsed = {
    baseSha: undefined,
    geminiModel: undefined,
    openaiModel: undefined,
    timeoutMs: DEFAULT_TIMEOUT_MS,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--base-sha') {
      if (i + 1 >= argv.length) return { error: 'INVALID_CLI_ARGS' };
      parsed.baseSha = argv[++i];
    } else if (token.startsWith('--base-sha=')) {
      parsed.baseSha = token.slice('--base-sha='.length);
    } else if (token === '--gemini-model') {
      if (i + 1 >= argv.length) return { error: 'INVALID_CLI_ARGS' };
      parsed.geminiModel = argv[++i];
    } else if (token.startsWith('--gemini-model=')) {
      parsed.geminiModel = token.slice('--gemini-model='.length);
    } else if (token === '--openai-model') {
      if (i + 1 >= argv.length) return { error: 'INVALID_CLI_ARGS' };
      parsed.openaiModel = argv[++i];
    } else if (token.startsWith('--openai-model=')) {
      parsed.openaiModel = token.slice('--openai-model='.length);
    } else if (token === '--timeout-ms') {
      if (i + 1 >= argv.length) return { error: 'INVALID_CLI_ARGS' };
      parsed.timeoutMs = Number(argv[++i]);
    } else if (token.startsWith('--timeout-ms=')) {
      parsed.timeoutMs = Number(token.slice('--timeout-ms='.length));
    } else {
      return { error: 'UNKNOWN_CLI_OPTION' };
    }
  }

  if (
    !Number.isInteger(parsed.timeoutMs) ||
    parsed.timeoutMs < MIN_TIMEOUT_MS ||
    parsed.timeoutMs > MAX_TIMEOUT_MS
  ) {
    return { error: 'INVALID_TIMEOUT_MS' };
  }

  return { value: parsed };
}

function makeHoldResult(reasonCode, timestamp) {
  return {
    exitCode: 1,
    payload: {
      status: 'HOLD',
      verified: false,
      timestamp,
      reason_code: reasonCode,
      holds: { ...STANDARD_HOLDS },
    },
  };
}

async function fetchJsonOnce(fetchImpl, urlString, expectedOrigin, init, timeoutMs, providerPrefix) {
  const url = new URL(urlString);
  if (url.origin !== expectedOrigin || url.search !== '') {
    return { ok: false, reasonCode: `${providerPrefix}_INVALID_ENDPOINT` };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetchImpl(url.toString(), {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err && typeof err === 'object' && err.name === 'AbortError') {
      return { ok: false, reasonCode: `${providerPrefix}_TIMEOUT` };
    }
    return { ok: false, reasonCode: `${providerPrefix}_NETWORK_ERROR` };
  } finally {
    clearTimeout(timer);
  }

  if (
    response.type === 'opaqueredirect' ||
    (response.status >= 300 && response.status < 400)
  ) {
    return { ok: false, reasonCode: `${providerPrefix}_REDIRECT_REJECTED` };
  }

  if (response.status !== 200) {
    return { ok: false, reasonCode: `${providerPrefix}_HTTP_DENIED` };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return { ok: false, reasonCode: `${providerPrefix}_INVALID_JSON` };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, reasonCode: `${providerPrefix}_INVALID_PAYLOAD` };
  }

  return { ok: true, data };
}

function verifyGeminiResponse(data, requestedCode, expectedDigest) {
  const responseId = typeof data.responseId === 'string' ? data.responseId.trim() : '';
  if (!responseId) {
    return { ok: false, reasonCode: 'GEMINI_MISSING_RESPONSE_ID' };
  }

  const modelId = typeof data.modelVersion === 'string' ? data.modelVersion.trim() : '';
  if (!modelId) {
    return { ok: false, reasonCode: 'GEMINI_MISSING_MODEL_ID' };
  }

  if (!Array.isArray(data.candidates) || data.candidates.length !== 1) {
    return { ok: false, reasonCode: 'GEMINI_INVALID_CANDIDATES' };
  }

  const candidate = data.candidates[0];
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, reasonCode: 'GEMINI_INVALID_CANDIDATES' };
  }

  if (candidate.finishReason && candidate.finishReason !== 'STOP') {
    return { ok: false, reasonCode: 'GEMINI_PARTIAL_OR_BLOCKED_RESULT' };
  }

  const parts = candidate.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return { ok: false, reasonCode: 'GEMINI_EMPTY_PARTS' };
  }

  const execParts = [];
  const resultParts = [];
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    if (part.functionCall || part.functionResponse) {
      return { ok: false, reasonCode: 'GEMINI_UNEXPECTED_TOOL_USE' };
    }
    if (part.executableCode !== undefined) execParts.push(part.executableCode);
    if (part.codeExecutionResult !== undefined) resultParts.push(part.codeExecutionResult);
  }

  if (execParts.length === 0 || resultParts.length === 0) {
    return { ok: false, reasonCode: 'GEMINI_NO_TOOL_EXECUTION' };
  }

  if (execParts.length !== 1 || resultParts.length !== 1) {
    return { ok: false, reasonCode: 'GEMINI_MULTIPLE_TOOL_EXECUTIONS' };
  }

  const execCode = execParts[0];
  const execResult = resultParts[0];

  if (
    !execCode ||
    typeof execCode !== 'object' ||
    String(execCode.language || '').toUpperCase() !== 'PYTHON' ||
    typeof execCode.code !== 'string'
  ) {
    return { ok: false, reasonCode: 'GEMINI_INVALID_EXECUTABLE_CODE' };
  }

  if (normalizeCode(execCode.code) !== normalizeCode(requestedCode)) {
    return { ok: false, reasonCode: 'GEMINI_CODE_MISMATCH' };
  }

  if (
    !execResult ||
    typeof execResult !== 'object' ||
    execResult.outcome !== 'OUTCOME_OK' ||
    typeof execResult.output !== 'string'
  ) {
    return { ok: false, reasonCode: 'GEMINI_EXECUTION_FAILED' };
  }

  if (execResult.output.trim() !== expectedDigest) {
    return { ok: false, reasonCode: 'GEMINI_DIGEST_MISMATCH' };
  }

  return { ok: true, responseId, modelId };
}

function verifyOpenAIResponse(data, requestedCode, expectedDigest) {
  const responseId = typeof data.id === 'string' ? data.id.trim() : '';
  if (!responseId) {
    return { ok: false, reasonCode: 'OPENAI_MISSING_RESPONSE_ID' };
  }

  const modelId = typeof data.model === 'string' ? data.model.trim() : '';
  if (!modelId) {
    return { ok: false, reasonCode: 'OPENAI_MISSING_MODEL_ID' };
  }

  if (data.status !== 'completed') {
    return { ok: false, reasonCode: 'OPENAI_INCOMPLETE_OR_FAILED_STATUS' };
  }

  if (data.error != null || data.incomplete_details != null) {
    return { ok: false, reasonCode: 'OPENAI_PARTIAL_OR_ERROR_RESULT' };
  }

  if (!Array.isArray(data.output) || data.output.length === 0) {
    return { ok: false, reasonCode: 'OPENAI_EMPTY_OUTPUT' };
  }

  const codeCalls = [];
  for (const item of data.output) {
    if (!item || typeof item !== 'object') {
      return { ok: false, reasonCode: 'OPENAI_INVALID_OUTPUT_ITEM' };
    }
    if (item.type === 'code_interpreter_call') {
      codeCalls.push(item);
    } else if (item.type === 'message' || item.type === 'reasoning') {
      continue;
    } else {
      return { ok: false, reasonCode: 'OPENAI_UNEXPECTED_TOOL_USE' };
    }
  }

  if (codeCalls.length === 0) {
    return { ok: false, reasonCode: 'OPENAI_NO_TOOL_EXECUTION' };
  }

  if (codeCalls.length !== 1) {
    return { ok: false, reasonCode: 'OPENAI_MULTIPLE_TOOL_EXECUTIONS' };
  }

  const call = codeCalls[0];
  const toolId = typeof call.id === 'string' ? call.id.trim() : '';
  if (!toolId) {
    return { ok: false, reasonCode: 'OPENAI_MISSING_TOOL_ID' };
  }

  if (call.status !== 'completed') {
    return { ok: false, reasonCode: 'OPENAI_TOOL_EXECUTION_FAILED' };
  }

  if (typeof call.code !== 'string' || normalizeCode(call.code) !== normalizeCode(requestedCode)) {
    return { ok: false, reasonCode: 'OPENAI_CODE_MISMATCH' };
  }

  if (!Array.isArray(call.outputs) || call.outputs.length === 0) {
    return { ok: false, reasonCode: 'OPENAI_MISSING_TOOL_OUTPUTS' };
  }

  const logOutputs = [];
  for (const out of call.outputs) {
    if (!out || typeof out !== 'object' || out.type !== 'logs' || typeof out.logs !== 'string') {
      return { ok: false, reasonCode: 'OPENAI_UNEXPECTED_TOOL_OUTPUT' };
    }
    logOutputs.push(out.logs);
  }

  if (logOutputs.length !== 1) {
    return { ok: false, reasonCode: 'OPENAI_MULTIPLE_TOOL_OUTPUTS' };
  }

  if (logOutputs[0].trim() !== expectedDigest) {
    return { ok: false, reasonCode: 'OPENAI_DIGEST_MISMATCH' };
  }

  return { ok: true, responseId, toolId, modelId };
}

export async function runProviderCheck(options = {}) {
  const argv = options.argv ?? process.argv.slice(2);
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const uuidImpl = options.randomUUID ?? randomUUID;
  const nowImpl = options.now ?? (() => new Date().toISOString());
  const scriptFiles = options.scriptFiles ?? CANDIDATE_SCRIPT_FILES;
  const seenResponseIds = options.seenResponseIds ?? new Set();
  const seenNonces = options.seenNonces ?? new Set();

  const timestamp = nowImpl();

  // 1. Parse and validate CLI arguments before touching network
  const cli = parseCliArgs(argv);
  if (cli.error) {
    return makeHoldResult(cli.error, timestamp);
  }

  const { baseSha: rawBaseSha, geminiModel: cliGeminiModel, openaiModel: cliOpenAIModel, timeoutMs } =
    cli.value;

  // 2. Require both server credentials (never printed or inspected in output)
  const geminiApiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  const openaiApiKey = typeof env.OPENAI_API_KEY === 'string' ? env.OPENAI_API_KEY.trim() : '';
  if (!geminiApiKey || !openaiApiKey) {
    return makeHoldResult('MISSING_CREDENTIALS', timestamp);
  }

  // 3. Require both model IDs (CLI option or env var)
  const geminiModel = String(cliGeminiModel ?? env.GEMINI_MODEL ?? '').trim();
  const openaiModel = String(cliOpenAIModel ?? env.OPENAI_MODEL ?? '').trim();
  if (
    !geminiModel ||
    !openaiModel ||
    !MODEL_ID_REGEX.test(geminiModel) ||
    !MODEL_ID_REGEX.test(openaiModel)
  ) {
    return makeHoldResult('MISSING_OR_INVALID_MODEL_ID', timestamp);
  }

  // 4. Require operator-supplied verified 40-hex base SHA
  const baseSha = typeof rawBaseSha === 'string' ? rawBaseSha.trim().toLowerCase() : '';
  if (!BASE_SHA_REGEX.test(baseSha)) {
    return makeHoldResult('INVALID_BASE_SHA', timestamp);
  }

  if (typeof fetchImpl !== 'function') {
    return makeHoldResult('FETCH_UNAVAILABLE', timestamp);
  }

  // 5. Compute SHA-256 of both candidate script files together + fresh UUID challenge
  let scriptDigest;
  try {
    scriptDigest = computeScriptsDigest(scriptFiles);
  } catch {
    return makeHoldResult('SCRIPT_DIGEST_UNAVAILABLE', timestamp);
  }

  const nonce = String(uuidImpl()).trim();
  if (!nonce || seenNonces.has(nonce)) {
    return makeHoldResult('DUPLICATE_OR_INVALID_NONCE', timestamp);
  }
  seenNonces.add(nonce);

  let expectedDigest;
  let pythonCode;
  try {
    ({ expectedDigest, pythonCode } = buildSyntheticChallenge({
      nonce,
      baseSha,
      scriptDigest,
    }));
  } catch {
    return makeHoldResult('CHALLENGE_BUILD_FAILED', timestamp);
  }

  const promptText = [
    'Run this exact Python code once using the Python code execution tool without changing any character, and output only its stdout:',
    '',
    '```python',
    pythonCode,
    '```',
  ].join('\n');

  // 6. Call Gemini first (isolated credential via x-goog-api-key)
  const geminiUrl = `${GEMINI_ORIGIN}/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`;
  const geminiBody = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ],
    tools: [{ codeExecution: {} }],
    generationConfig: { temperature: 0 },
  });

  const geminiFetch = await fetchJsonOnce(
    fetchImpl,
    geminiUrl,
    GEMINI_ORIGIN,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': geminiApiKey,
      },
      body: geminiBody,
    },
    timeoutMs,
    'GEMINI'
  );

  if (!geminiFetch.ok) {
    return makeHoldResult(geminiFetch.reasonCode, timestamp);
  }

  const geminiCheck = verifyGeminiResponse(geminiFetch.data, pythonCode, expectedDigest);
  if (!geminiCheck.ok) {
    return makeHoldResult(geminiCheck.reasonCode, timestamp);
  }

  if (seenResponseIds.has(geminiCheck.responseId)) {
    return makeHoldResult('REPLAYED_RESPONSE_ID', timestamp);
  }

  // 7. Call OpenAI second (isolated credential via Authorization: Bearer)
  const openaiUrl = `${OPENAI_ORIGIN}/v1/responses`;
  const openaiBody = JSON.stringify({
    model: openaiModel,
    input: promptText,
    tools: [
      {
        type: 'code_interpreter',
        container: { type: 'auto' },
      },
    ],
    tool_choice: 'required',
    store: false,
    include: ['code_interpreter_call.outputs'],
    temperature: 0,
  });

  const openaiFetch = await fetchJsonOnce(
    fetchImpl,
    openaiUrl,
    OPENAI_ORIGIN,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiApiKey}`,
      },
      body: openaiBody,
    },
    timeoutMs,
    'OPENAI'
  );

  if (!openaiFetch.ok) {
    return makeHoldResult(openaiFetch.reasonCode, timestamp);
  }

  const openaiCheck = verifyOpenAIResponse(openaiFetch.data, pythonCode, expectedDigest);
  if (!openaiCheck.ok) {
    return makeHoldResult(openaiCheck.reasonCode, timestamp);
  }

  if (
    openaiCheck.responseId === geminiCheck.responseId ||
    seenResponseIds.has(openaiCheck.responseId)
  ) {
    return makeHoldResult('REPLAYED_RESPONSE_ID', timestamp);
  }

  seenResponseIds.add(geminiCheck.responseId);
  seenResponseIds.add(openaiCheck.responseId);

  return {
    exitCode: 0,
    payload: {
      status: 'PASS',
      verified: true,
      timestamp,
      nonce,
      base_sha: baseSha,
      script_digest: scriptDigest,
      providers: {
        gemini: {
          response_id: geminiCheck.responseId,
          model_id: geminiCheck.modelId,
        },
        openai: {
          response_id: openaiCheck.responseId,
          tool_id: openaiCheck.toolId,
          model_id: openaiCheck.modelId,
        },
      },
      scope: 'PROVIDER_EXECUTION_ONLY',
      holds: { ...STANDARD_HOLDS },
    },
  };
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  runProviderCheck()
    .then(({ exitCode, payload }) => {
      process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
      process.exitCode = exitCode;
    })
    .catch(() => {
      const fallback = makeHoldResult('INTERNAL_CHECK_ERROR', new Date().toISOString());
      process.stdout.write(`${JSON.stringify(fallback.payload, null, 2)}\n`);
      process.exitCode = 1;
    });
}
