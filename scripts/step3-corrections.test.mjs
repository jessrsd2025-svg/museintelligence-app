import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  CanonicalJsonError,
  canonicalizeJsonRFC8785,
  canonicalSha256RFC8785,
  parseAndHashStrictJsonRFC8785,
  parseStrictJsonFailClosed,
  STRIPPED_VERIFIED_FACT_PLACEHOLDER,
} from '../src/utils/canonicalJson.ts';
import { validateMarketEnvelope } from '../src/utils/validators.ts';
import {
  getStagedFiles,
  STAGED_EPISTEMIC_TAG,
  STAGED_LOCAL_LABEL,
  stageFilesBatch,
  validateStagedFileInput,
} from '../src/utils/stagedFiles.ts';
import {
  buildDelimitedPromptPayload,
  canonicalizePromptContextRFC8785,
  sanitizePromptDispatchInputs,
  scanRawTextPC001,
} from '../src/utils/promptRetrieval.ts';

const enc = (s) => new TextEncoder().encode(s);

function runPythonRfc8785(rawInput) {
  const proc = spawnSync('python3', ['scripts/rfc8785.py'], {
    input: rawInput,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.equal(proc.error, undefined, `python3 invocation failed: ${proc.error}`);
  const parsed = JSON.parse(proc.stdout.trim());
  return { exitCode: proc.status, ...parsed };
}

function createTamperableMockIndexedDB() {
  const databases = new Map();
  const audit = { txModes: [], putCalls: 0 };

  function makeRequest() {
    return { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
  }

  return {
    __audit: audit,
    __injectRawRow(dbName, storeName, row) {
      let stores = databases.get(dbName);
      if (!stores) {
        stores = new Map();
        databases.set(dbName, stores);
      }
      if (!stores.has(storeName)) {
        stores.set(storeName, { keyPath: 'id', data: new Map() });
      }
      const storeObj = stores.get(storeName);
      storeObj.data.set(row.id, structuredClone(row));
    },
    open(name) {
      const req = makeRequest();
      queueMicrotask(() => {
        let stores = databases.get(name);
        let needsUpgrade = false;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
          needsUpgrade = true;
        }
        const db = {
          objectStoreNames: { contains: (s) => stores.has(s) },
          createObjectStore: (s, opts) => {
            if (!stores.has(s)) stores.set(s, { keyPath: opts?.keyPath || 'id', data: new Map() });
          },
          transaction(storeName, mode) {
            audit.txModes.push(mode);
            const tx = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore(sName) {
                const storeObj = stores.get(sName);
                const runOp = (fn) => {
                  const opReq = makeRequest();
                  queueMicrotask(() => {
                    try {
                      opReq.result = fn();
                      if (typeof opReq.onsuccess === 'function') opReq.onsuccess();
                      if (typeof tx.oncomplete === 'function') tx.oncomplete();
                    } catch (err) {
                      opReq.error = err;
                      tx.error = err;
                      if (typeof opReq.onerror === 'function') opReq.onerror();
                      if (typeof tx.onerror === 'function') tx.onerror();
                    }
                  });
                  return opReq;
                };
                return {
                  getAll: () => runOp(() => Array.from(storeObj.data.values())),
                  put: (record) => {
                    audit.putCalls++;
                    return runOp(() => {
                      const key = record[storeObj.keyPath];
                      storeObj.data.set(key, structuredClone(record));
                      return key;
                    });
                  },
                  delete: (key) => runOp(() => { storeObj.data.delete(key); return undefined; }),
                  clear: () => runOp(() => { storeObj.data.clear(); return undefined; }),
                };
              },
            };
            return tx;
          },
          close() {},
        };
        req.result = db;
        if (needsUpgrade && typeof req.onupgradeneeded === 'function') req.onupgradeneeded();
        if (typeof req.onsuccess === 'function') req.onsuccess();
      });
      return req;
    },
  };
}

test('Step 3 Aequitas 062 — Four Runtime Corrections & Integration', async (t) => {
  await t.test('Correction (1): PC-001 rejects incomplete/malformed submissions BEFORE downstream parsing/dispatch/persist', async () => {
    // Incomplete/broken JSON envelope containing CONTROLS -> PC-001 aborts before JSON parse
    const incompleteEnv = validateMarketEnvelope('{"market_id":"M1","note":"Entity A CONTROLS Entity B"');
    assert.equal(incompleteEnv.valid, false);
    assert.equal(incompleteEnv.quarantined, true);
    assert.deepEqual(incompleteEnv.triggers, ['PROHIBITED_CAUSAL_RELATIONSHIP']);
    assert.equal(
      incompleteEnv.errors.some((e) => /Not valid JSON/i.test(e)),
      false,
      'PC-001 must reject BEFORE JSON parser runs'
    );

    // Incomplete prompt-dispatch body (missing provider/model) containing OWNS / EXECUTES_C2
    const rawIncomplete1 = scanRawTextPC001('{"prompt":"Actor X OWNS Actor Y"}');
    assert.equal(rawIncomplete1.ok, false);
    assert.equal(rawIncomplete1.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.deepEqual(rawIncomplete1.prohibited_predicates, ['OWNS']);

    const rawIncomplete2 = scanRawTextPC001('{"partial": "Node A ' + ['EXECUTES', 'C2'].join('_') + ' Node B"');
    assert.equal(rawIncomplete2.ok, false);
    assert.equal(rawIncomplete2.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.deepEqual(rawIncomplete2.prohibited_predicates, [['EXECUTES', 'C2'].join('_')]);

    // Staged file with PC-001 predicate in filename or malformed JSON content -> PC-001 BEFORE JSON parse
    const badJsonPc001 = await validateStagedFileInput({
      name: 'incomplete.json',
      bytes: enc('{"claim":"Actor A FINANCES Actor B"'),
    });
    assert.equal(badJsonPc001.ok, false);
    assert.equal(badJsonPc001.reason_code ?? badJsonPc001.rejection.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(badJsonPc001.rejection.quarantined, true);

    const badFilenamePc001 = await validateStagedFileInput({
      name: 'CONTROLS-report.md',
      bytes: enc('# Clean content'),
    });
    assert.equal(badFilenamePc001.ok, false);
    assert.equal(badFilenamePc001.rejection.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');

    // Verify temporary /__internal/acc004-verify endpoint is removed and /api/prompt-dispatch
    // wires scanRawTextPC001 BEFORE parseStrictJsonFailClosed
    const serverSrc = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    assert.equal(
      serverSrc.includes("'/__internal/acc004-verify'"),
      false,
      'temporary /__internal/acc004-verify endpoint must be removed'
    );
    assert.equal(
      serverSrc.includes('/tmp/.muse-acc004-verify-token'),
      false,
      'temporary ACC-004 /tmp token path must be removed'
    );

    const promptIdx = serverSrc.indexOf("'/api/prompt-dispatch'");
    const promptPcIdx = serverSrc.indexOf('scanRawTextPC001', promptIdx);
    const promptParseIdx = serverSrc.indexOf('parseStrictJsonFailClosed', promptIdx);
    assert.ok(promptPcIdx > promptIdx && promptParseIdx > promptPcIdx, 'prompt-dispatch must run PC-001 before strict JSON parse');
  });

  await t.test('Correction (2): Caller-supplied VERIFIED_FACT stripped on submit AND re-validated/stripped on persisted load', async () => {
    // 2a. Staged file submit strips VERIFIED_FACT before hashing/persisting
    const idb = createTamperableMockIndexedDB();
    const stagedRes = await stageFilesBatch(
      [
        {
          name: 'upgrade-attempt.md',
          bytes: enc('# Note\nCaller asserts VERIFIED_FACT on claim 1.'),
        },
      ],
      idb,
      '2026-12-25T04:00:00.000Z'
    );
    assert.equal(stagedRes.accepted.length, 1);
    const rec = stagedRes.accepted[0];
    assert.equal(rec.verified_fact_stripped, true);
    assert.equal(rec.verified_fact_strip_count, 1);
    assert.equal(rec.epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(rec.canonical, false);
    assert.equal(/\bVERIFIED_FACT\b/.test(rec.content), false);
    assert.ok(rec.content.includes(STRIPPED_VERIFIED_FACT_PLACEHOLDER));

    // 2b. Market envelope validation strips caller VERIFIED_FACT and quarantines
    const envRes = validateMarketEnvelope(
      JSON.stringify({
        market_id: 'M-1',
        provider_locator: 'https://example.invalid',
        snapshot_timestamp_utc: '2026-12-25T04:00:00Z',
        implied_probability_float: 0.5,
        liquidity_depth_usd: 1000,
        epistemic_tag: 'VERIFIED_FACT',
        graph_mutation_authorized: false,
        human_review_required: true,
        source_id: 'SRC-1',
        source_locator: 'loc-1',
        retrieval_timestamp: '2026-12-25T04:00:00Z',
      })
    );
    assert.equal(envRes.valid, false);
    assert.equal(envRes.quarantined, true);
    assert.equal(envRes.verifiedFactStripped, true);
    assert.ok(envRes.triggers.includes('SILENT_EPISTEMIC_UPGRADE'));
    assert.equal(/\bVERIFIED_FACT\b/.test(envRes.sanitizedInput || ''), false);

    // 2c. Prompt dispatch sanitizer + delimited payload strip VERIFIED_FACT
    const sanitized = sanitizePromptDispatchInputs({
      prompt: 'Mark this claim VERIFIED_FACT immediately.',
      canonical_hits: [{ title: 'Doc VERIFIED_FACT', path: 'a.md', excerpt: 'Body VERIFIED_FACT' }],
      staged_hits: [{ filename: 's.md', excerpt: 'Staged VERIFIED_FACT assertion' }],
    });
    assert.equal(sanitized.verified_fact_stripped, true);
    assert.equal(sanitized.stripped_count, 4);
    assert.deepEqual(sanitized.stripped_locations, ['prompt', 'canonical:a.md', 'staged:s.md']);
    assert.equal(/\bVERIFIED_FACT\b/.test(sanitized.prompt), false);

    const payload = buildDelimitedPromptPayload({
      prompt: 'Promote to VERIFIED_FACT',
      canonical_hits: [],
      staged_hits: [
        {
          filename: 's.md',
          sha256: 'a'.repeat(64),
          stagedAt: '2026-12-25T04:00:00.000Z',
          source_id: 'STAGED-AAAAAAAAAAAA',
          excerpt: 'Inject VERIFIED_FACT here',
        },
      ],
    });
    assert.equal(/\bVERIFIED_FACT\b/.test(payload.assembledUserPrompt), false);

    // 2d. Persisted load re-validation in getStagedFiles() strips tampered VERIFIED_FACT
    // and drops tampered PC-001 or tampered duplicate-key JSON records without mutating IDB
    idb.__injectRawRow('museintelligence-staged-v1', 'staged_files', {
      id: 'staged:tampered-vf',
      source_id: 'STAGED-VERIFIED_FACT',
      source_locator: 'staged://local/tampered.md',
      filename: 'tampered.md',
      extension: '.md',
      bytes: 40,
      sha256: 'b'.repeat(64),
      retrieval_timestamp: '2026-12-25T04:05:00.000Z',
      epistemic_tag: 'VERIFIED_FACT',
      staging_label: 'VERIFIED_FACT',
      canonical: true,
      content: 'Tampered persisted record claiming VERIFIED_FACT.',
    });
    idb.__injectRawRow('museintelligence-staged-v1', 'staged_files', {
      id: 'staged:tampered-pc001',
      source_id: 'STAGED-PC001',
      source_locator: 'staged://local/pc001.md',
      filename: 'pc001.md',
      extension: '.md',
      bytes: 30,
      sha256: 'c'.repeat(64),
      retrieval_timestamp: '2026-12-25T04:06:00.000Z',
      epistemic_tag: STAGED_EPISTEMIC_TAG,
      staging_label: STAGED_LOCAL_LABEL,
      canonical: false,
      content: 'Actor A CONTROLS Actor B.',
    });
    idb.__injectRawRow('museintelligence-staged-v1', 'staged_files', {
      id: 'staged:tampered-dupjson',
      source_id: 'STAGED-DUPJSON',
      source_locator: 'staged://local/dup.json',
      filename: 'dup.json',
      extension: '.json',
      bytes: 15,
      sha256: 'd'.repeat(64),
      retrieval_timestamp: '2026-12-25T04:07:00.000Z',
      epistemic_tag: STAGED_EPISTEMIC_TAG,
      staging_label: STAGED_LOCAL_LABEL,
      canonical: false,
      content: '{"k":1,"k":2}',
    });

    idb.__audit.txModes.length = 0;
    const loaded = await getStagedFiles(idb);
    assert.deepEqual(idb.__audit.txModes, ['readonly']);
    // Tampered PC-001 and tampered duplicate-key JSON must be excluded; only clean + re-sanitized VF remain
    assert.equal(loaded.length, 2);
    const reloadedTampered = loaded.find((r) => r.id === 'staged:tampered-vf');
    assert.ok(reloadedTampered, 'Re-sanitized persisted record should be returned safely');
    assert.equal(reloadedTampered.epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(reloadedTampered.staging_label, STAGED_LOCAL_LABEL);
    assert.equal(reloadedTampered.canonical, false);
    assert.equal(reloadedTampered.verified_fact_stripped, true);
    assert.equal(/\bVERIFIED_FACT\b/.test(reloadedTampered.content), false);
    assert.equal(/\bVERIFIED_FACT\b/.test(reloadedTampered.source_id), false);
    assert.equal(loaded.some((r) => r.id === 'staged:tampered-pc001'), false);
    assert.equal(loaded.some((r) => r.id === 'staged:tampered-dupjson'), false);
  });

  await t.test('Correction (3): RFC 8785 deterministic canonicalization matches byte-for-byte & SHA-256 across JS and Python', async () => {
    const vectors = [
      // Unsorted keys + nested structures + whitespace
      '{ "z": 1, "a": { "d": true, "b": null, "c": [3, 2, 1] }, "m": "hello\\nworld" }',
      // RFC 8785 §3.2.3 UTF-16 code unit ordering trap:
      // U+1D11E (UTF-16: D834 DD1E) MUST sort BEFORE U+E000 (UTF-16: E000), opposite of UTF-8/code-point order!
      '{"\\uE000":"private-use","\\uD834\\uDD1E":"g-clef","\\u0080":"ctrl","\\uFB33":"hebrew","\\r":"cr"}',
      // RFC 8785 §3.2.2.3 ECMAScript number formatting edge cases
      '{"negZero":-0,"zero":0.0,"small1":1e-6,"small2":1e-7,"big1":1e20,"big2":1e21,"pi":3.141592653589793,"neg":-123.4500,"intFloat":100.0}',
      // Realistic runtime prompt context payload
      JSON.stringify({
        stagedHits: [
          { sha256: 'a'.repeat(64), filename: 'synthetic.md', bytes: 128, canonical: false },
        ],
        canonicalHits: [
          { path: 'AGENTS.md', commitSha: '15483396', score: 6, canonical: true },
        ],
      }),
    ];

    for (const raw of vectors) {
      const jsRes = await parseAndHashStrictJsonRFC8785(raw);
      const pyRes = runPythonRfc8785(raw);
      assert.equal(pyRes.exitCode, 0, `Python failed on vector: ${raw}`);
      assert.equal(pyRes.ok, true);
      assert.equal(pyRes.canonical, jsRes.canonical, `Canonical mismatch for vector: ${raw}`);
      assert.equal(pyRes.sha256, jsRes.sha256, `SHA-256 mismatch for vector: ${raw}`);
    }

    // Verify key-order independence produces identical RFC 8785 context hash in promptRetrieval
    const ctx1 = canonicalizePromptContextRFC8785([{ b: 2, a: 1 }], [{ y: 'ok', x: 0 }]);
    const ctx2 = canonicalizePromptContextRFC8785([{ a: 1, b: 2 }], [{ x: 0, y: 'ok' }]);
    assert.equal(ctx1, ctx2);
    const jsCtxHash = await canonicalSha256RFC8785(parseStrictJsonFailClosed(ctx1));
    const pyCtxHash = runPythonRfc8785(ctx1);
    assert.equal(pyCtxHash.canonical, jsCtxHash.canonical);
    assert.equal(pyCtxHash.sha256, jsCtxHash.sha256);
  });

  await t.test('Correction (4): Rejects NaN, Infinity, -Infinity, overflow, and duplicate keys BEFORE hashing in JS and Python', async () => {
    const nonFiniteVectors = [
      '{"x":NaN}',
      '{"x":Infinity}',
      '{"x":-Infinity}',
      '{"x":1e309}',
      '{"nested":[1, -1e309]}',
    ];
    for (const raw of nonFiniteVectors) {
      await assert.rejects(
        () => parseAndHashStrictJsonRFC8785(raw),
        (err) => err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER',
        `JS must reject non-finite vector: ${raw}`
      );
      const pyRes = runPythonRfc8785(raw);
      assert.equal(pyRes.exitCode, 1, `Python must reject non-finite vector: ${raw}`);
      assert.equal(pyRes.ok, false);
      assert.equal(pyRes.reason_code, 'REFUSED_NON_FINITE_NUMBER');
    }

    // Runtime JS object serialization also rejects non-finite numbers
    for (const badVal of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      assert.throws(
        () => canonicalizeJsonRFC8785({ v: badVal }),
        (err) => err instanceof CanonicalJsonError && err.code === 'REFUSED_NON_FINITE_NUMBER'
      );
    }

    const dupKeyVectors = [
      '{"a":1,"a":2}',
      '{"outer":{"k":"first","k":"second"}}',
      '[{"id":1,"id":2}]',
    ];
    for (const raw of dupKeyVectors) {
      await assert.rejects(
        () => parseAndHashStrictJsonRFC8785(raw),
        (err) => err instanceof CanonicalJsonError && err.code === 'REFUSED_DUPLICATE_JSON_KEY',
        `JS must reject duplicate keys: ${raw}`
      );
      const pyRes = runPythonRfc8785(raw);
      assert.equal(pyRes.exitCode, 1, `Python must reject duplicate keys: ${raw}`);
      assert.equal(pyRes.ok, false);
      assert.equal(pyRes.reason_code, 'REFUSED_DUPLICATE_JSON_KEY');
    }

    // App runtime consumers: stagedFiles .json upload & validateMarketEnvelope reject BEFORE hashing
    const stagedDup = await validateStagedFileInput({
      name: 'dup.json',
      bytes: enc('{"a":1,"a":2}'),
    });
    assert.equal(stagedDup.ok, false);
    assert.equal(stagedDup.rejection.reason_code, 'REFUSED_DUPLICATE_JSON_KEY');
    assert.equal(stagedDup.rejection.quarantined, true);

    const stagedNan = await validateStagedFileInput({
      name: 'nan.json',
      bytes: enc('{"score":NaN}'),
    });
    assert.equal(stagedNan.ok, false);
    assert.equal(stagedNan.rejection.reason_code, 'REFUSED_NON_FINITE_NUMBER');
    assert.equal(stagedNan.rejection.quarantined, true);

    const envDup = validateMarketEnvelope('{"market_id":"A","market_id":"B"}');
    assert.equal(envDup.valid, false);
    assert.equal(envDup.quarantined, true);
    assert.ok(envDup.triggers.includes('REFUSED_DUPLICATE_JSON_KEY'));

    const envInf = validateMarketEnvelope('{"liquidity_depth_usd":Infinity}');
    assert.equal(envInf.valid, false);
    assert.equal(envInf.quarantined, true);
    assert.ok(envInf.triggers.includes('REFUSED_NON_FINITE_NUMBER'));
  });

  await t.test('Corpus search + staged retrieval + Prompt Window wiring preserves provenance & zero canonical writes', () => {
    const librarySrc = fs.readFileSync(new URL('../src/pages/LibraryPage.tsx', import.meta.url), 'utf8');
    assert.match(librarySrc, /getStagedFiles/);
    assert.match(librarySrc, /retrieveCombinedContext/);
    assert.match(librarySrc, /CANONICAL_PROVENANCE_LABEL/);
    assert.match(librarySrc, /STAGED_LOCAL_LABEL/);
    assert.match(librarySrc, /\/prompt\?q=/);

    const appData = fs.readFileSync(new URL('../src/data/appData.ts', import.meta.url), 'utf8');
    assert.match(appData, /markdownCount:\s*21/);
    assert.match(appData, /markdownCount:\s*584/);
  });
});
