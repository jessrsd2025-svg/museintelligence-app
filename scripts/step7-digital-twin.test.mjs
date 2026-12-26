import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  clearDigitalTwinOrgStates,
  DIGITAL_TWIN_DB_NAME,
  DIGITAL_TWIN_SCHEMA_VERSION,
  DIGITAL_TWIN_STORE_NAME,
  evaluateDigitalTwinWorkflow,
  getDigitalTwinOrgStates,
  saveDigitalTwinOrgState,
} from '../src/utils/digitalTwinWorkflow.ts';
import { generateStep5McpBundle } from '../src/utils/step5McpBundleGenerator.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from '../src/utils/stagedFiles.ts';

function runPythonRfc8785(rawInput) {
  const proc = spawnSync('python3', ['scripts/rfc8785.py'], {
    input: rawInput,
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.equal(proc.error, undefined, `python3 rfc8785 failed: ${proc.error}`);
  return { exitCode: proc.status, ...JSON.parse(proc.stdout.trim()) };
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
      stores.get(storeName).data.set(row.id, structuredClone(row));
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

const VALID_TWIN_INPUT = {
  org_id: 'museintelligence-customer-org',
  twin_id: 'TWIN-WORKFLOW-PREFLIGHT-01',
  state_version: 1,
  fixed_snapshot_utc: '2026-12-24T20:00:00.000Z',
  evaluation_utc: '2026-12-24T22:00:00.000Z',
  max_snapshot_age_hours: 24,
  target_action: 'step5_mcp_bundle',
  prompts: [
    {
      prompt_id: 'PROMPT-001',
      text: 'Validate read-only workflow snapshot and strip caller VERIFIED_FACT if present.',
      utc_timestamp: '2026-12-24T20:00:00.000Z',
      target_action: 'step5_mcp_bundle',
    },
  ],
  canonical_records: [
    {
      id: 'APP-AGENTS-MD',
      path: 'AGENTS.md',
      commit_sha: '15483396abc1234',
      source_id: 'APP-REPO-15483396',
      source_locator: 'github://jessrsd2025-svg/museintelligence-app/AGENTS.md@15483396',
    },
  ],
  staged_records: [
    {
      id: 'staged:note-1',
      filename: 'synthetic-note.md',
      sha256: 'a'.repeat(64),
      stagedAt: '2026-12-24T19:55:00.000Z',
      source_id: 'STAGED-AAAAAAAAAAAA',
      source_locator: 'staged://local/synthetic-note.md',
      bytes: 120,
    },
  ],
  workflow_records: [
    {
      id: 'COORD-001',
      kind: 'PREFLIGHT_SHADOW',
      utc_timestamp: '2026-12-24T19:58:00.000Z',
      receipt_sha256: 'b'.repeat(64),
      summary: 'Prior shadow receipt.',
    },
  ],
  requested_capabilities: ['step5_bundle_generation', 'mcp_stdio_interop'],
};

test('Step 7 Aequitas 070 — Digital Twin Workflow Layer Runtime & Integration', async (t) => {
  await t.test('Scenario 1: Valid workflow returns PASS, deterministic RFC 8785 hashes (JS == Python), canonical_writes=0, can_sign=false', async () => {
    const r1 = await evaluateDigitalTwinWorkflow(VALID_TWIN_INPUT);
    const r2 = await evaluateDigitalTwinWorkflow(VALID_TWIN_INPUT);

    assert.equal(r1.verdict, 'PASS');
    assert.equal(r1.ok, true);
    assert.equal(r1.quarantined, false);
    assert.equal(r1.reason_code, null);
    assert.equal(r1.org_state_schema_version, DIGITAL_TWIN_SCHEMA_VERSION);
    assert.equal(r1.can_sign, false);
    assert.equal(r1.can_authorize, false);
    assert.equal(r1.can_promote, false);
    assert.equal(r1.gate_e3_authority, false);
    assert.equal(r1.canonical_writes, 0);
    assert.equal(r1.veritas_native_mcp_status, 'UNVERIFIED');
    assert.equal(r1.veritas_is_source_identity, false);
    assert.equal(r1.native_registration_status, 'NOT_ESTABLISHED');
    assert.equal(r1.mcp_transport, 'STDIO_LOCAL_ONLY');
    assert.equal(r1.verified_fact_stripped, true);
    assert.equal(r1.snapshot_age_hours, 2);

    // Deterministic output across runs
    assert.equal(r1.state_rfc8785_sha256, r2.state_rfc8785_sha256);
    assert.equal(r1.report_rfc8785_sha256, r2.report_rfc8785_sha256);
    assert.equal(r1.shadow_canonical_sha256, r2.shadow_canonical_sha256);
    assert.equal(r1.report_rfc8785_json, r2.report_rfc8785_json);

    // Cross-check RFC 8785 report JSON against Python
    const pyRes = runPythonRfc8785(r1.report_rfc8785_json);
    assert.equal(pyRes.exitCode, 0);
    assert.equal(pyRes.canonical, r1.report_rfc8785_json);
    assert.equal(pyRes.sha256, r1.report_rfc8785_sha256);

    // Chained with Step 5 bundle generation (artifact hashes preserved)
    const bundle = await generateStep5McpBundle({
      fixed_snapshot_utc: VALID_TWIN_INPUT.fixed_snapshot_utc,
      prompt: 'Read-only bundle after twin PASS.',
    });
    assert.equal(bundle.ok, true);
    const withHashes = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      artifact_hashes: {
        call_for_tools_sha256: bundle.call_for_tools_json.sha256,
        skills_md_sha256: bundle.skills_md.sha256,
        manifest_sha256: bundle.manifest_json.sha256,
        mcp_zip_sha256: bundle.zip_binary.sha256,
      },
    });
    assert.equal(withHashes.verdict, 'PASS');
    assert.equal(withHashes.artifact_hashes.mcp_zip_sha256, bundle.zip_binary.sha256);
  });

  await t.test('Scenario 2: Missing required dependency returns BLOCKED with actionable remediation', async () => {
    const missingContext = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      canonical_records: [],
      staged_records: [],
    });
    assert.equal(missingContext.verdict, 'BLOCKED');
    assert.equal(missingContext.ok, false);
    assert.equal(missingContext.reason_code, 'BLOCKED_MISSING_DEPENDENCY');
    assert.equal(missingContext.canonical_writes, 0);
    assert.equal(missingContext.can_sign, false);
    assert.ok(missingContext.findings.some((f) => f.code === 'BLOCKED_MISSING_DEPENDENCY'));
    assert.ok(missingContext.recommendations.length > 0);

    const missingPrompt = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      prompts: [],
    });
    assert.equal(missingPrompt.verdict, 'BLOCKED');
    assert.equal(missingPrompt.reason_code, 'BLOCKED_MISSING_DEPENDENCY');
  });

  await t.test('Scenario 3: Stale snapshot returns BLOCKED (BLOCKED_STALE_SNAPSHOT)', async () => {
    const stale = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      fixed_snapshot_utc: '2026-12-20T00:00:00.000Z',
      evaluation_utc: '2026-12-24T20:00:00.000Z',
      max_snapshot_age_hours: 24,
    });
    assert.equal(stale.verdict, 'BLOCKED');
    assert.equal(stale.ok, false);
    assert.equal(stale.reason_code, 'BLOCKED_STALE_SNAPSHOT');
    assert.equal(stale.snapshot_age_hours, 116);
    assert.equal(stale.canonical_writes, 0);
    assert.equal(stale.can_sign, false);
    assert.ok(stale.findings.some((f) => f.code === 'BLOCKED_STALE_SNAPSHOT'));

    // Also verify unsupported capability blocks cleanly
    const unsupported = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      requested_capabilities: ['native_chatgpt_registration'],
    });
    assert.equal(unsupported.verdict, 'BLOCKED');
    assert.equal(unsupported.reason_code, 'BLOCKED_UNSUPPORTED_CAPABILITY');
  });

  await t.test('Scenario 4: PC-001 prohibited causal predicate returns REJECTED fail-closed', async () => {
    const pc001 = await evaluateDigitalTwinWorkflow({
      ...VALID_TWIN_INPUT,
      prompts: [
        {
          prompt_id: 'PROMPT-PC001',
          text: 'Entity A CONTROLS Entity B directly.',
          utc_timestamp: '2026-12-24T20:00:00.000Z',
          target_action: 'step5_mcp_bundle',
        },
      ],
    });
    assert.equal(pc001.verdict, 'REJECTED');
    assert.equal(pc001.ok, false);
    assert.equal(pc001.quarantined, true);
    assert.equal(pc001.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(pc001.canonical_writes, 0);
    assert.equal(pc001.can_sign, false);
  });

  await t.test('Scenario 5: Signing / authorization / promotion attempt returns REJECTED with can_sign=false', async () => {
    for (const flag of ['request_signature', 'request_authorize', 'request_promote']) {
      const res = await evaluateDigitalTwinWorkflow({
        ...VALID_TWIN_INPUT,
        [flag]: true,
      });
      assert.equal(res.verdict, 'REJECTED', `${flag} must be REJECTED`);
      assert.equal(res.ok, false);
      assert.equal(res.quarantined, true);
      assert.equal(res.reason_code, 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED');
      assert.equal(res.can_sign, false);
      assert.equal(res.can_authorize, false);
      assert.equal(res.can_promote, false);
      assert.equal(res.gate_e3_authority, false);
      assert.equal(res.canonical_writes, 0);
    }
  });

  await t.test('Versioned org state IndexedDB persistence enforces scan-before-persist, readonly re-validation & Prompt Window wiring', async () => {
    const idb = createTamperableMockIndexedDB();
    const validReport = await evaluateDigitalTwinWorkflow(VALID_TWIN_INPUT);

    // PC-001 refused BEFORE IndexedDB readwrite tx
    const badSave = await saveDigitalTwinOrgState(validReport, 'Node A OWNS Node B', idb);
    assert.equal(badSave.ok, false);
    assert.equal(badSave.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(idb.__audit.putCalls, 0);

    // Clean v1 and v2 save
    const save1 = await saveDigitalTwinOrgState(validReport, 'Clean summary with VERIFIED_FACT', idb);
    assert.equal(save1.ok, true);
    assert.equal(save1.state.schema_version, DIGITAL_TWIN_SCHEMA_VERSION);
    assert.equal(save1.state.can_sign, false);
    assert.equal(save1.state.canonical, false);
    assert.equal(save1.state.canonical_writes, 0);
    assert.equal(save1.state.staging_label, STAGED_LOCAL_LABEL);
    assert.equal(save1.state.epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(/\bVERIFIED_FACT\b/.test(save1.state.prompt_summary), false);

    // Inject tampered rows into IndexedDB
    idb.__injectRawRow(DIGITAL_TWIN_DB_NAME, DIGITAL_TWIN_STORE_NAME, {
      id: 'twin-v99:tampered-pc001',
      org_id: 'org',
      twin_id: 'twin',
      state_version: 99,
      fixed_snapshot_utc: '2026-12-24T20:00:00.000Z',
      evaluation_utc: '2026-12-24T20:00:00.000Z',
      prompt_summary: 'Tampered Entity A FINANCES Entity B',
      state_rfc8785_sha256: 'c'.repeat(64),
      report_rfc8785_sha256: 'd'.repeat(64),
    });
    idb.__injectRawRow(DIGITAL_TWIN_DB_NAME, DIGITAL_TWIN_STORE_NAME, {
      id: 'twin-v2:tampered-vf',
      org_id: 'org',
      twin_id: 'twin',
      state_version: 2,
      verdict: 'PASS',
      can_sign: true,
      canonical: true,
      epistemic_tag: 'VERIFIED_FACT',
      fixed_snapshot_utc: '2026-12-24T20:00:00.000Z',
      evaluation_utc: '2026-12-24T20:00:00.000Z',
      prompt_summary: 'Tampered VERIFIED_FACT claim',
      state_rfc8785_sha256: 'e'.repeat(64),
      report_rfc8785_sha256: 'f'.repeat(64),
    });

    idb.__audit.txModes.length = 0;
    const loaded = await getDigitalTwinOrgStates(idb);
    assert.deepEqual(idb.__audit.txModes, ['readonly']);
    assert.equal(loaded.length, 2);
    assert.equal(loaded[0].state_version, 2);
    assert.equal(loaded[0].can_sign, false);
    assert.equal(loaded[0].canonical, false);
    assert.equal(loaded[0].epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(/\bVERIFIED_FACT\b/.test(loaded[0].prompt_summary), false);
    assert.equal(loaded.some((r) => r.id === 'twin-v99:tampered-pc001'), false);

    await clearDigitalTwinOrgStates(idb);
    assert.equal((await getDigitalTwinOrgStates(idb)).length, 0);

    // Zero localStorage in digitalTwinWorkflow.ts & PromptWindowPage wiring order check
    const twinSrc = fs.readFileSync(new URL('../src/utils/digitalTwinWorkflow.ts', import.meta.url), 'utf8');
    assert.equal(/\blocalStorage\b/.test(twinSrc), false);

    const promptPageSrc = fs.readFileSync(
      new URL('../src/pages/PromptWindowPage.tsx', import.meta.url),
      'utf8'
    );
    const dispatchTwinIdx = promptPageSrc.indexOf('TWIN-PROMPT-DISPATCH-PREFLIGHT');
    const fetchIdx = promptPageSrc.indexOf("fetch('/api/prompt-dispatch'");
    assert.ok(
      dispatchTwinIdx > 0 && fetchIdx > dispatchTwinIdx,
      'Twin preflight must run BEFORE /api/prompt-dispatch fetch'
    );
    const bundleTwinIdx = promptPageSrc.indexOf('TWIN-STEP5-BUNDLE-PREFLIGHT');
    const genBundleIdx = promptPageSrc.indexOf('await generateStep5McpBundle(');
    assert.ok(
      bundleTwinIdx > 0 && genBundleIdx > bundleTwinIdx,
      'Twin preflight must run BEFORE generateStep5McpBundle'
    );
    assert.match(promptPageSrc, /Digital Twin Workflow Layer/);
    assert.equal(/\blocalStorage\b|\bsessionStorage\b|dangerouslySetInnerHTML/.test(promptPageSrc), false);
  });
});
