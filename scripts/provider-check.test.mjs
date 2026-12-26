import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildSyntheticChallenge,
  CANDIDATE_SCRIPT_FILES,
  computeScriptsDigest,
  runProviderCheck,
} from './provider-check.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const CHECK_SCRIPT_PATH = join(SCRIPT_DIR, 'provider-check.mjs');

const VALID_BASE_SHA = '1548339638ef88b1cb6ad501dc661d4d936587a9';
const FIXED_NONCE = '00000000-0000-4000-8000-000000000001';
const FIXED_TIME = '2026-12-22T20:00:00.000Z';
const TEST_GEMINI_KEY = 'test-gemini-sentinel-do-not-leak';
const TEST_OPENAI_KEY = 'test-openai-sentinel-do-not-leak';

function baseEnv(overrides = {}) {
  return {
    GEMINI_API_KEY: TEST_GEMINI_KEY,
    OPENAI_API_KEY: TEST_OPENAI_KEY,
    GEMINI_MODEL: 'gemini-2.5-flash',
    OPENAI_MODEL: 'gpt-4.1',
    ...overrides,
  };
}

function makeExpectedChallenge(nonce = FIXED_NONCE, baseSha = VALID_BASE_SHA) {
  const scriptDigest = computeScriptsDigest(CANDIDATE_SCRIPT_FILES);
  return {
    scriptDigest,
    ...buildSyntheticChallenge({ nonce, baseSha, scriptDigest }),
  };
}

function jsonResponse(status, body, extra = {}) {
  return {
    status,
    type: extra.type ?? 'basic',
    async json() {
      return body;
    },
  };
}

function validGeminiPayload({
  code,
  output,
  responseId = 'gem-resp-001',
  modelVersion = 'gemini-2.5-flash-001',
}) {
  return {
    responseId,
    modelVersion,
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          role: 'model',
          parts: [
            { executableCode: { language: 'PYTHON', code } },
            { codeExecutionResult: { outcome: 'OUTCOME_OK', output: `${output}\n` } },
            { text: output },
          ],
        },
      },
    ],
  };
}

function validOpenAIPayload({
  code,
  output,
  id = 'resp_openai_001',
  toolId = 'ci_call_001',
  model = 'gpt-4.1-2026-04-14',
}) {
  return {
    id,
    model,
    status: 'completed',
    error: null,
    incomplete_details: null,
    output: [
      {
        type: 'code_interpreter_call',
        id: toolId,
        status: 'completed',
        code,
        outputs: [{ type: 'logs', logs: `${output}\n` }],
      },
      {
        type: 'message',
        id: 'msg_001',
        status: 'completed',
        role: 'assistant',
        content: [{ type: 'output_text', text: output }],
      },
    ],
  };
}

function assertSanitizedHold(result, expectedReason) {
  assert.equal(result.exitCode, 1);
  assert.equal(result.payload.status, 'HOLD');
  assert.equal(result.payload.verified, false);
  assert.equal(result.payload.reason_code, expectedReason);
  assert.deepEqual(result.payload.holds, {
    instruction_parity: 'HOLD',
    mcp_acceptance: 'HOLD',
    release: 'HOLD',
  });
  assert.equal('providers' in result.payload, false);
  const serialized = JSON.stringify(result.payload);
  assert.equal(serialized.includes(TEST_GEMINI_KEY), false);
  assert.equal(serialized.includes(TEST_OPENAI_KEY), false);
}

describe('provider-check offline tests (mocked responses, zero live calls)', () => {
  it('holds before network when GEMINI_API_KEY is missing', async () => {
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv({ GEMINI_API_KEY: '' }),
      fetchImpl: async () => {
        calls += 1;
        throw new Error('should not call network');
      },
      now: () => FIXED_TIME,
    });
    assert.equal(calls, 0);
    assertSanitizedHold(res, 'MISSING_CREDENTIALS');
  });

  it('holds before network when OPENAI_API_KEY is missing', async () => {
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv({ OPENAI_API_KEY: '   ' }),
      fetchImpl: async () => {
        calls += 1;
        throw new Error('should not call network');
      },
      now: () => FIXED_TIME,
    });
    assert.equal(calls, 0);
    assertSanitizedHold(res, 'MISSING_CREDENTIALS');
  });

  it('holds before network when model IDs are missing', async () => {
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv({ GEMINI_MODEL: '', OPENAI_MODEL: '' }),
      fetchImpl: async () => {
        calls += 1;
        throw new Error('should not call network');
      },
      now: () => FIXED_TIME,
    });
    assert.equal(calls, 0);
    assertSanitizedHold(res, 'MISSING_OR_INVALID_MODEL_ID');
  });

  it('holds before network on wrong base SHA format (short SHA, branch name, missing)', async () => {
    for (const badArgs of [
      [],
      ['--base-sha', 'main'],
      ['--base-sha', '15483396'],
      ['--base-sha', 'zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz'],
      ['--base-sha', `${VALID_BASE_SHA}a`],
    ]) {
      let calls = 0;
      const res = await runProviderCheck({
        argv: badArgs,
        env: baseEnv(),
        fetchImpl: async () => {
          calls += 1;
          throw new Error('should not call network');
        },
        now: () => FIXED_TIME,
      });
      assert.equal(calls, 0);
      assertSanitizedHold(res, 'INVALID_BASE_SHA');
    }
  });

  it('holds on Gemini HTTP denial without calling OpenAI or leaking raw error text', async () => {
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        return jsonResponse(403, {
          error: { message: `API key rejected: ${TEST_GEMINI_KEY} raw-secret-detail` },
        });
      },
    });
    assert.equal(calls, 1);
    assertSanitizedHold(res, 'GEMINI_HTTP_DENIED');
    assert.equal(JSON.stringify(res.payload).includes('raw-secret-detail'), false);
  });

  it('holds on OpenAI HTTP denial without leaking partial Gemini IDs or raw error text', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        return jsonResponse(401, {
          error: { message: `Unauthorized bearer ${TEST_OPENAI_KEY} openai-raw-detail` },
        });
      },
    });
    assert.equal(calls, 2);
    assertSanitizedHold(res, 'OPENAI_HTTP_DENIED');
    const serialized = JSON.stringify(res.payload);
    assert.equal(serialized.includes('openai-raw-detail'), false);
    assert.equal(serialized.includes('gem-resp-001'), false);
  });

  it('rejects redirects (no redirects followed, no retries)', async () => {
    let calls = 0;
    const res = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async (_url, init) => {
        calls += 1;
        assert.equal(init.redirect, 'manual');
        return jsonResponse(302, {});
      },
    });
    assert.equal(calls, 1);
    assertSanitizedHold(res, 'GEMINI_REDIRECT_REJECTED');
  });

  it('rejects stale digest result from an earlier nonce (Gemini and OpenAI)', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge(FIXED_NONCE);
    const staleDigest = createHash('sha256').update('stale-earlier-challenge').digest('hex');

    const gemStale = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () =>
        jsonResponse(200, validGeminiPayload({ code: pythonCode, output: staleDigest })),
    });
    assertSanitizedHold(gemStale, 'GEMINI_DIGEST_MISMATCH');

    let calls = 0;
    const openaiStale = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        return jsonResponse(200, validOpenAIPayload({ code: pythonCode, output: staleDigest }));
      },
    });
    assertSanitizedHold(openaiStale, 'OPENAI_DIGEST_MISMATCH');
  });

  it('rejects replayed or duplicate response IDs', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();
    const seenResponseIds = new Set(['gem-resp-replayed']);
    const replayed = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      seenResponseIds,
      fetchImpl: async () =>
        jsonResponse(
          200,
          validGeminiPayload({
            code: pythonCode,
            output: expectedDigest,
            responseId: 'gem-resp-replayed',
          })
        ),
    });
    assertSanitizedHold(replayed, 'REPLAYED_RESPONSE_ID');

    let calls = 0;
    const duplicateAcrossProviders = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(
            200,
            validGeminiPayload({
              code: pythonCode,
              output: expectedDigest,
              responseId: 'same-id-001',
            })
          );
        }
        return jsonResponse(
          200,
          validOpenAIPayload({
            code: pythonCode,
            output: expectedDigest,
            id: 'same-id-001',
          })
        );
      },
    });
    assertSanitizedHold(duplicateAcrossProviders, 'REPLAYED_RESPONSE_ID');
  });

  it('rejects plain text only responses without Python tool execution', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();

    const gemTextOnly = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () =>
        jsonResponse(200, {
          responseId: 'gem-text-001',
          modelVersion: 'gemini-2.5-flash-001',
          candidates: [
            {
              finishReason: 'STOP',
              content: { role: 'model', parts: [{ text: expectedDigest }] },
            },
          ],
        }),
    });
    assertSanitizedHold(gemTextOnly, 'GEMINI_NO_TOOL_EXECUTION');

    let calls = 0;
    const openaiTextOnly = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        return jsonResponse(200, {
          id: 'resp_text_001',
          model: 'gpt-4.1',
          status: 'completed',
          output: [
            {
              type: 'message',
              role: 'assistant',
              content: [{ type: 'output_text', text: expectedDigest }],
            },
          ],
        });
      },
    });
    assertSanitizedHold(openaiTextOnly, 'OPENAI_NO_TOOL_EXECUTION');
  });

  it('rejects extra or duplicate tool executions (Gemini and OpenAI)', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();

    const gemExtra = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () =>
        jsonResponse(200, {
          responseId: 'gem-multi-001',
          modelVersion: 'gemini-2.5-flash-001',
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                role: 'model',
                parts: [
                  { executableCode: { language: 'PYTHON', code: pythonCode } },
                  { codeExecutionResult: { outcome: 'OUTCOME_OK', output: expectedDigest } },
                  { executableCode: { language: 'PYTHON', code: pythonCode } },
                  { codeExecutionResult: { outcome: 'OUTCOME_OK', output: expectedDigest } },
                ],
              },
            },
          ],
        }),
    });
    assertSanitizedHold(gemExtra, 'GEMINI_MULTIPLE_TOOL_EXECUTIONS');

    let calls = 0;
    const openaiExtraCall = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        const payload = validOpenAIPayload({ code: pythonCode, output: expectedDigest });
        payload.output.push({
          type: 'code_interpreter_call',
          id: 'ci_call_002',
          status: 'completed',
          code: pythonCode,
          outputs: [{ type: 'logs', logs: `${expectedDigest}\n` }],
        });
        return jsonResponse(200, payload);
      },
    });
    assertSanitizedHold(openaiExtraCall, 'OPENAI_MULTIPLE_TOOL_EXECUTIONS');

    let calls2 = 0;
    const openaiUnexpectedTool = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls2 += 1;
        if (calls2 === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        const payload = validOpenAIPayload({ code: pythonCode, output: expectedDigest });
        payload.output.push({ type: 'web_search_call', id: 'ws_001', status: 'completed' });
        return jsonResponse(200, payload);
      },
    });
    assertSanitizedHold(openaiUnexpectedTool, 'OPENAI_UNEXPECTED_TOOL_USE');
  });

  it('rejects mismatched Python code even when stdout matches expected digest', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();
    const tamperedCode = `print("${expectedDigest}")`;

    const gemMismatch = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () =>
        jsonResponse(200, validGeminiPayload({ code: tamperedCode, output: expectedDigest })),
    });
    assertSanitizedHold(gemMismatch, 'GEMINI_CODE_MISMATCH');

    let calls = 0;
    const openaiMismatch = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        return jsonResponse(200, validOpenAIPayload({ code: tamperedCode, output: expectedDigest }));
      },
    });
    assertSanitizedHold(openaiMismatch, 'OPENAI_CODE_MISMATCH');
  });

  it('rejects partial results and missing OpenAI tool ID', async () => {
    const { pythonCode, expectedDigest } = makeExpectedChallenge();

    const gemPartial = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        const p = validGeminiPayload({ code: pythonCode, output: expectedDigest });
        p.candidates[0].finishReason = 'MAX_TOKENS';
        return jsonResponse(200, p);
      },
    });
    assertSanitizedHold(gemPartial, 'GEMINI_PARTIAL_OR_BLOCKED_RESULT');

    let calls = 0;
    const openaiNoToolId = await runProviderCheck({
      argv: ['--base-sha', VALID_BASE_SHA],
      env: baseEnv(),
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async () => {
        calls += 1;
        if (calls === 1) {
          return jsonResponse(200, validGeminiPayload({ code: pythonCode, output: expectedDigest }));
        }
        return jsonResponse(
          200,
          validOpenAIPayload({ code: pythonCode, output: expectedDigest, toolId: '' })
        );
      },
    });
    assertSanitizedHold(openaiNoToolId, 'OPENAI_MISSING_TOOL_ID');
  });

  it('passes on a matching mock pair, isolates credentials, enforces API shapes, and keeps holds', async () => {
    const { scriptDigest, pythonCode, expectedDigest } = makeExpectedChallenge();
    const recordedCalls = [];

    const res = await runProviderCheck({
      argv: [
        '--base-sha',
        VALID_BASE_SHA.toUpperCase(),
        '--gemini-model',
        'gemini-2.5-pro',
        '--openai-model=gpt-5-mini',
      ],
      env: {
        GEMINI_API_KEY: TEST_GEMINI_KEY,
        OPENAI_API_KEY: TEST_OPENAI_KEY,
      },
      randomUUID: () => FIXED_NONCE,
      now: () => FIXED_TIME,
      fetchImpl: async (url, init) => {
        recordedCalls.push({ url, init, body: JSON.parse(init.body) });
        if (recordedCalls.length === 1) {
          return jsonResponse(
            200,
            validGeminiPayload({
              code: pythonCode,
              output: expectedDigest,
              responseId: 'gem-resp-pass-01',
              modelVersion: 'gemini-2.5-pro-001',
            })
          );
        }
        return jsonResponse(
          200,
          validOpenAIPayload({
            code: pythonCode,
            output: expectedDigest,
            id: 'resp_openai_pass_01',
            toolId: 'ci_tool_pass_01',
            model: 'gpt-5-mini-2026-08-01',
          })
        );
      },
    });

    assert.equal(res.exitCode, 0);
    assert.equal(recordedCalls.length, 2);

    // Verify Gemini call (first) + credential isolation
    const gemReq = recordedCalls[0];
    assert.equal(
      gemReq.url,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent'
    );
    assert.equal(gemReq.init.method, 'POST');
    assert.equal(gemReq.init.redirect, 'manual');
    assert.ok(gemReq.init.signal);
    assert.equal(gemReq.init.headers['x-goog-api-key'], TEST_GEMINI_KEY);
    assert.equal(gemReq.init.headers.Authorization, undefined);
    assert.equal(JSON.stringify(gemReq.init.headers).includes(TEST_OPENAI_KEY), false);
    assert.deepEqual(gemReq.body.tools, [{ codeExecution: {} }]);

    // Verify OpenAI call (second) + credential isolation + exact Responses API parameters
    const oaiReq = recordedCalls[1];
    assert.equal(oaiReq.url, 'https://api.openai.com/v1/responses');
    assert.equal(oaiReq.init.method, 'POST');
    assert.equal(oaiReq.init.redirect, 'manual');
    assert.ok(oaiReq.init.signal);
    assert.equal(oaiReq.init.headers.Authorization, `Bearer ${TEST_OPENAI_KEY}`);
    assert.equal(oaiReq.init.headers['x-goog-api-key'], undefined);
    assert.equal(JSON.stringify(oaiReq.init.headers).includes(TEST_GEMINI_KEY), false);
    assert.equal(oaiReq.body.model, 'gpt-5-mini');
    assert.deepEqual(oaiReq.body.tools, [
      { type: 'code_interpreter', container: { type: 'auto' } },
    ]);
    assert.equal(oaiReq.body.tool_choice, 'required');
    assert.equal(oaiReq.body.store, false);
    assert.deepEqual(oaiReq.body.include, ['code_interpreter_call.outputs']);

    // Verify sanitized output contract
    assert.deepEqual(res.payload, {
      status: 'PASS',
      verified: true,
      timestamp: FIXED_TIME,
      nonce: FIXED_NONCE,
      base_sha: VALID_BASE_SHA,
      script_digest: scriptDigest,
      providers: {
        gemini: {
          response_id: 'gem-resp-pass-01',
          model_id: 'gemini-2.5-pro-001',
        },
        openai: {
          response_id: 'resp_openai_pass_01',
          tool_id: 'ci_tool_pass_01',
          model_id: 'gpt-5-mini-2026-08-01',
        },
      },
      scope: 'PROVIDER_EXECUTION_ONLY',
      holds: {
        instruction_parity: 'HOLD',
        mcp_acceptance: 'HOLD',
        release: 'HOLD',
      },
    });

    const serialized = JSON.stringify(res.payload);
    assert.equal(serialized.includes(TEST_GEMINI_KEY), false);
    assert.equal(serialized.includes(TEST_OPENAI_KEY), false);
  });

  it('exits nonzero with sanitized HOLD JSON when invoked as CLI with missing credentials', () => {
    const proc = spawnSync(
      process.execPath,
      [CHECK_SCRIPT_PATH, '--base-sha', VALID_BASE_SHA],
      {
        env: {},
        encoding: 'utf8',
      }
    );
    assert.equal(proc.status, 1);
    assert.equal(proc.stderr, '');
    const parsed = JSON.parse(proc.stdout);
    assert.equal(parsed.status, 'HOLD');
    assert.equal(parsed.verified, false);
    assert.equal(parsed.reason_code, 'MISSING_CREDENTIALS');
    assert.deepEqual(parsed.holds, {
      instruction_parity: 'HOLD',
      mcp_acceptance: 'HOLD',
      release: 'HOLD',
    });
  });
});
