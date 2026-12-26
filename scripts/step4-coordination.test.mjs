import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  assertNotVeritasSourceIdentity,
  clearCoordinationEntries,
  COORDINATION_DB_NAME,
  COORDINATION_STORE_NAME,
  enforceBoundaryOperation,
  evaluatePreflightShadowSync,
  getCoordinationEntries,
  recordCoordinationEntry,
  runDigitalTwinPreflightShadow,
  VERITAS_NATIVE_MCP_STATUS,
} from '../src/utils/coordinationRuntime.ts';
import {
  buildCallForToolsJsonArtifact,
  buildSkillsMdArtifact,
  prepareMcpZipPackagePlan,
} from '../src/utils/step5PackageInterfaces.ts';
import { STRIPPED_VERIFIED_FACT_PLACEHOLDER } from '../src/utils/canonicalJson.ts';
import { STAGED_EPISTEMIC_TAG, STAGED_LOCAL_LABEL } from '../src/utils/stagedFiles.ts';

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

test('Step 4 Aequitas 064 — Executable Coordination Runtime, Boundary, Veritas Guard, Digital Twin Shadow & Step 5 Interfaces', async (t) => {
  await t.test('SVG MCP READ-above / staged WRITE-below boundary enforcer fails closed', () => {
    const readAbove = enforceBoundaryOperation({
      zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      target: 'svg://corpus/manifest',
    });
    assert.equal(readAbove.ok, true);
    assert.equal(readAbove.canonical_writes, 0);
    assert.equal(readAbove.reason_code, null);

    for (const op of ['WRITE', 'STAGED_WRITE', 'MUTATE', 'DELETE']) {
      const denied = enforceBoundaryOperation({
        zone: 'ABOVE_BOUNDARY_SVG_MCP',
        operation: op,
        target: 'svg://corpus/manifest',
      });
      assert.equal(denied.ok, false, `Above-boundary ${op} must be refused`);
      assert.equal(denied.reason_code, 'REFUSED_ABOVE_BOUNDARY_WRITE');
      assert.equal(denied.quarantined, true);
      assert.equal(denied.canonical_writes, 0);
    }

    const stagedWriteBelow = enforceBoundaryOperation({
      zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'STAGED_WRITE',
      target: 'coordination_entry:SYNTH-1',
    });
    assert.equal(stagedWriteBelow.ok, true);
    assert.equal(stagedWriteBelow.provenance_label, STAGED_LOCAL_LABEL);
    assert.equal(stagedWriteBelow.canonical_writes, 0);

    const unsupportedBelow = enforceBoundaryOperation({
      zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      operation: 'DELETE',
      target: 'coordination_entry:SYNTH-1',
    });
    assert.equal(unsupportedBelow.ok, false);
    assert.equal(unsupportedBelow.reason_code, 'REFUSED_UNSUPPORTED_BELOW_BOUNDARY_MUTATION');
    assert.equal(unsupportedBelow.quarantined, true);

    const pc001Target = enforceBoundaryOperation({
      zone: 'ABOVE_BOUNDARY_SVG_MCP',
      operation: 'READ',
      target: 'EntityA CONTROLS EntityB',
    });
    assert.equal(pc001Target.ok, false);
    assert.equal(pc001Target.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(pc001Target.quarantined, true);
  });

  await t.test('Veritas native MCP guard stays UNVERIFIED (not simulated) and refuses source-identity claims', () => {
    const clean = assertNotVeritasSourceIdentity({
      source_id: 'DOC-PINNED-001',
      source_locator: 'https://github.com/MuseIntelligence/museintelligence-library/blob/8706e1bb/README.md',
    });
    assert.equal(clean.ok, true);
    assert.equal(clean.veritas_native_mcp_status, VERITAS_NATIVE_MCP_STATUS);
    assert.equal(clean.veritas_native_mcp_status, 'UNVERIFIED');
    assert.equal(clean.veritas_is_source_identity, false);
    assert.equal(clean.simulated, false);
    assert.equal(clean.reason_code, null);

    const refusedCases = [
      { source_id: 'veritas-mcp-01', source_locator: 'https://example.invalid/doc' },
      { source_id: 'DOC-002', source_locator: 'mcp://veritas/identity-root' },
      { source_id: 'veritas_native_mcp', source_locator: 'local://x' },
      { source_id: 'DOC-003', source_locator: 'local://y', claimed_veritas_source_identity: true },
    ];
    for (const c of refusedCases) {
      const res = assertNotVeritasSourceIdentity(c);
      assert.equal(res.ok, false);
      assert.equal(res.reason_code, 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY');
      assert.equal(res.veritas_native_mcp_status, 'UNVERIFIED');
      assert.equal(res.veritas_is_source_identity, false);
      assert.equal(res.simulated, false);
      assert.equal(res.quarantined, true);
    }
  });

  await t.test('Digital twin preflight shadow enforces NON_SIGNER, strips VERIFIED_FACT, and matches Python RFC 8785', async () => {
    const fixedUtc = '2026-12-25T05:00:00.000Z';
    const baseInput = {
      twin_id: 'TWIN-PREFLIGHT-SHADOW-01',
      prompt: 'Evaluate staged note with caller VERIFIED_FACT claim.',
      canonical_ref_ids: ['B-DOC', 'A-DOC'],
      staged_ref_digests: [
        { filename: 'z.md', sha256: 'b'.repeat(64) },
        { filename: 'a.md', sha256: 'a'.repeat(64) },
      ],
      boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
      boundary_operation: 'READ',
      utc_timestamp: fixedUtc,
    };

    const asyncRes = await runDigitalTwinPreflightShadow(baseInput);
    assert.equal(asyncRes.ok, true);
    assert.equal(asyncRes.role, 'PREFLIGHT_SHADOW');
    assert.equal(asyncRes.can_sign, false);
    assert.equal(asyncRes.gate_e3_authority, false);
    assert.equal(asyncRes.canonical, false);
    assert.equal(asyncRes.canonical_writes, 0);
    assert.equal(asyncRes.verified_fact_stripped, true);
    assert.equal(/\bVERIFIED_FACT\b/.test(asyncRes.shadow_canonical_json || ''), false);
    assert.ok((asyncRes.shadow_canonical_json || '').includes(STRIPPED_VERIFIED_FACT_PLACEHOLDER));

    const syncRes = evaluatePreflightShadowSync(baseInput, (txt) =>
      crypto.createHash('sha256').update(txt, 'utf8').digest('hex')
    );
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.shadow_canonical_json, asyncRes.shadow_canonical_json);
    assert.equal(syncRes.shadow_canonical_sha256, asyncRes.shadow_canonical_sha256);

    const pyRes = runPythonRfc8785(asyncRes.shadow_canonical_json || '');
    assert.equal(pyRes.exitCode, 0);
    assert.equal(pyRes.canonical, asyncRes.shadow_canonical_json);
    assert.equal(pyRes.sha256, asyncRes.shadow_canonical_sha256);

    // Refuses signing or Gate E3 signer authority claims
    const signAttempt = await runDigitalTwinPreflightShadow({
      ...baseInput,
      request_signature: true,
    });
    assert.equal(signAttempt.ok, false);
    assert.equal(signAttempt.can_sign, false);
    assert.equal(signAttempt.gate_e3_authority, false);
    assert.equal(signAttempt.reason_code, 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED');
    assert.equal(signAttempt.quarantined, true);

    const signerClaim = await runDigitalTwinPreflightShadow({
      ...baseInput,
      claim_signer_authority: true,
    });
    assert.equal(signerClaim.ok, false);
    assert.equal(signerClaim.reason_code, 'REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED');

    // Refuses PC-001 causal predicate fail-closed
    const pc001Shadow = await runDigitalTwinPreflightShadow({
      ...baseInput,
      prompt: 'Node A OWNS Node B',
    });
    assert.equal(pc001Shadow.ok, false);
    assert.equal(pc001Shadow.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(pc001Shadow.quarantined, true);

    // Refuses above-boundary WRITE
    const writeAboveShadow = await runDigitalTwinPreflightShadow({
      ...baseInput,
      boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
      boundary_operation: 'WRITE',
    });
    assert.equal(writeAboveShadow.ok, false);
    assert.equal(writeAboveShadow.reason_code, 'REFUSED_ABOVE_BOUNDARY_WRITE');
  });

  await t.test('Persistent IndexedDB coordination ledger enforces scan-before-persist, RFC 8785, and re-validation on load', async () => {
    const idb = createTamperableMockIndexedDB();

    // PC-001 refused BEFORE any IndexedDB transaction or put
    const pc001Res = await recordCoordinationEntry(
      {
        dispatch_id: 'COORD-PC001',
        kind: 'PREFLIGHT_SHADOW',
        provider: 'local_preflight',
        model_id: 'shadow-v1',
        summary: 'Entity X FINANCES Entity Y',
        canonical_ref_count: 1,
        staged_ref_count: 1,
        receipt_sha256: 'a'.repeat(64),
      },
      idb
    );
    assert.equal(pc001Res.ok, false);
    assert.equal(pc001Res.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(idb.__audit.putCalls, 0);
    assert.equal(idb.__audit.txModes.length, 0);

    // Non-finite count refused BEFORE hashing or persisting
    const nanRes = await recordCoordinationEntry(
      {
        dispatch_id: 'COORD-NAN',
        kind: 'PREFLIGHT_SHADOW',
        provider: 'local_preflight',
        model_id: 'shadow-v1',
        summary: 'Clean summary',
        canonical_ref_count: Number.NaN,
        staged_ref_count: 0,
        receipt_sha256: 'a'.repeat(64),
      },
      idb
    );
    assert.equal(nanRes.ok, false);
    assert.equal(nanRes.reason_code, 'REFUSED_NON_FINITE_NUMBER');
    assert.equal(idb.__audit.putCalls, 0);

    // Clean entry strips caller VERIFIED_FACT and persists below boundary
    const okRes = await recordCoordinationEntry(
      {
        dispatch_id: 'COORD-OK-01',
        kind: 'PROMPT_DISPATCH_RECEIPT',
        provider: 'gemini',
        model_id: 'gemini-4-hydrogen',
        summary: 'Synthetic dispatch with VERIFIED_FACT tag stripped.',
        canonical_ref_count: 2,
        staged_ref_count: 1,
        receipt_sha256: 'c'.repeat(64),
        utc_timestamp: '2026-12-25T05:10:00.000Z',
      },
      idb
    );
    assert.equal(okRes.ok, true);
    assert.equal(okRes.entry.canonical, false);
    assert.equal(okRes.entry.can_sign, false);
    assert.equal(okRes.entry.boundary_zone, 'BELOW_BOUNDARY_STAGED_LOCAL');
    assert.equal(okRes.entry.staging_label, STAGED_LOCAL_LABEL);
    assert.equal(okRes.entry.epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(okRes.entry.verified_fact_stripped, true);
    assert.equal(/\bVERIFIED_FACT\b/.test(okRes.entry.summary), false);
    assert.match(okRes.entry.entry_canonical_sha256, /^[0-9a-f]{64}$/);
    assert.equal(idb.__audit.putCalls, 1);

    // Inject tampered rows into IndexedDB to test re-validation on readonly load
    idb.__injectRawRow(COORDINATION_DB_NAME, COORDINATION_STORE_NAME, {
      id: 'coord:tampered-pc001',
      dispatch_id: 'COORD-TAMP-1',
      kind: 'PREFLIGHT_SHADOW',
      provider: 'local_preflight',
      model_id: 'shadow',
      summary: 'Tampered row A CONTROLS B',
      canonical_ref_count: 0,
      staged_ref_count: 0,
      receipt_sha256: 'd'.repeat(64),
      entry_canonical_sha256: 'e'.repeat(64),
      utc_timestamp: '2026-12-25T05:11:00.000Z',
    });
    idb.__injectRawRow(COORDINATION_DB_NAME, COORDINATION_STORE_NAME, {
      id: 'coord:tampered-vf',
      dispatch_id: 'COORD-TAMP-2',
      kind: 'STEP5_PACKAGE_PLAN',
      provider: 'local_preflight',
      model_id: 'step5-plan',
      summary: 'Tampered persisted VERIFIED_FACT claim',
      epistemic_tag: 'VERIFIED_FACT',
      staging_label: 'VERIFIED_FACT',
      canonical: true,
      can_sign: true,
      canonical_ref_count: 1,
      staged_ref_count: 1,
      receipt_sha256: 'f'.repeat(64),
      entry_canonical_sha256: '1'.repeat(64),
      utc_timestamp: '2026-12-25T05:12:00.000Z',
    });

    idb.__audit.txModes.length = 0;
    const loaded = await getCoordinationEntries(idb);
    assert.deepEqual(idb.__audit.txModes, ['readonly']);
    assert.equal(loaded.length, 2);
    assert.equal(loaded.some((e) => e.id === 'coord:tampered-pc001'), false);
    const vfRow = loaded.find((e) => e.id === 'coord:tampered-vf');
    assert.ok(vfRow);
    assert.equal(vfRow.canonical, false);
    assert.equal(vfRow.can_sign, false);
    assert.equal(vfRow.epistemic_tag, STAGED_EPISTEMIC_TAG);
    assert.equal(vfRow.staging_label, STAGED_LOCAL_LABEL);
    assert.equal(vfRow.verified_fact_stripped, true);
    assert.equal(/\bVERIFIED_FACT\b/.test(vfRow.summary), false);
    assert.equal(Object.isFrozen(vfRow), true);

    await clearCoordinationEntries(idb);
    const afterClear = await getCoordinationEntries(idb);
    assert.equal(afterClear.length, 0);

    // Zero localStorage usage in new runtime files
    const coordSrc = fs.readFileSync(new URL('../src/utils/coordinationRuntime.ts', import.meta.url), 'utf8');
    const pkgSrc = fs.readFileSync(new URL('../src/utils/step5PackageInterfaces.ts', import.meta.url), 'utf8');
    assert.equal(/\blocalStorage\b/.test(coordSrc), false);
    assert.equal(/\blocalStorage\b/.test(pkgSrc), false);
  });

  await t.test('Step 5 package generation interfaces (skills.md, call-for-tools.json, MCP ZIP plan) validate & match Python RFC 8785', async () => {
    const fixedUtc = '2026-12-25T05:20:00.000Z';
    const validPlanSpec = {
      package_id: 'museintelligence-step5-interface',
      version: '0.1.0-staged',
      utc_timestamp: fixedUtc,
      skills_spec: {
        package_id: 'museintelligence-step5-interface',
        version: '0.1.0-staged',
        skills: [
          {
            skill_id: 'svg-mcp-corpus-read',
            title: 'SVG MCP Corpus Read',
            summary: 'Read-only observation above boundary; strip VERIFIED_FACT if caller injects.',
            boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
            operation: 'READ',
            source_id: 'CORPUS-PIN-605',
            source_locator: 'https://github.com/MuseIntelligence/museintelligence-library/commit/8706e1bb',
            retrieval_timestamp: fixedUtc,
          },
        ],
      },
      call_for_tools_spec: {
        package_id: 'museintelligence-step5-interface',
        version: '0.1.0-staged',
        tools: [
          {
            tool_id: 'tool-staged-write',
            name: 'Staged Local Note Writer',
            description: 'Client-only below-boundary staged write (non-canonical).',
            boundary_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
            operation: 'STAGED_WRITE',
            input_schema_keys: ['filename', 'content'],
            source_id: 'STAGED-STORE-IDB',
            source_locator: 'staged://local/indexeddb',
            retrieval_timestamp: fixedUtc,
          },
        ],
      },
      extra_entries: [
        {
          entry_path: 'staged/synthetic-note.md',
          content: '# Synthetic Note\nNon-canonical staged entry.',
          provenance_label: STAGED_LOCAL_LABEL,
          source_id: 'STAGED-NOTE-001',
          source_locator: 'staged://local/synthetic-note.md',
        },
      ],
    };

    const plan = await prepareMcpZipPackagePlan(validPlanSpec);
    assert.equal(plan.ok, true);
    assert.equal(plan.zip_binary_emitted, false);
    assert.equal(plan.ready_for_step5_emission, true);
    assert.equal(plan.canonical_writes, 0);
    assert.equal(plan.veritas_native_mcp_status, 'UNVERIFIED');
    assert.equal(plan.veritas_is_source_identity, false);
    assert.equal(plan.digital_twin_signer_allowed, false);
    assert.equal(plan.verified_fact_stripped, true);
    assert.equal(plan.holds.instruction_parity, 'HOLD');
    assert.equal(plan.holds.mcp_acceptance, 'HOLD');
    assert.equal(plan.holds.release, 'HOLD');
    assert.equal(plan.holds.gate_e3, 'DEFERRED_NEO4J_MCP_NODE');
    assert.equal(/\bVERIFIED_FACT\b/.test(plan.skills_md.content), false);
    assert.equal(plan.entries.length, 3);

    // Cross-check both call-for-tools.json and manifest.json against Python RFC 8785
    const pyTools = runPythonRfc8785(plan.call_for_tools_json.content);
    assert.equal(pyTools.exitCode, 0);
    assert.equal(pyTools.canonical, plan.call_for_tools_json.content);
    assert.equal(pyTools.sha256, plan.call_for_tools_json.sha256);

    const pyManifest = runPythonRfc8785(plan.manifest_json.content);
    assert.equal(pyManifest.exitCode, 0);
    assert.equal(pyManifest.canonical, plan.manifest_json.content);
    assert.equal(pyManifest.sha256, plan.manifest_json.sha256);

    // Refuses above-boundary WRITE in skills_spec or call_for_tools_spec
    const badBoundary = await buildSkillsMdArtifact({
      package_id: 'pkg',
      version: '0.1',
      skills: [
        {
          ...validPlanSpec.skills_spec.skills[0],
          boundary_zone: 'ABOVE_BOUNDARY_SVG_MCP',
          operation: 'WRITE',
        },
      ],
    });
    assert.equal(badBoundary.ok, false);
    assert.equal(badBoundary.reason_code, 'REFUSED_ABOVE_BOUNDARY_WRITE');

    // Refuses Veritas native MCP as source identity in call-for-tools.json
    const badVeritas = await buildCallForToolsJsonArtifact({
      package_id: 'pkg',
      version: '0.1',
      tools: [
        {
          ...validPlanSpec.call_for_tools_spec.tools[0],
          source_id: 'veritas-mcp-source',
        },
      ],
    });
    assert.equal(badVeritas.ok, false);
    assert.equal(badVeritas.reason_code, 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY');

    // Refuses PC-001 causal predicate in extra_entries
    const badPc001 = await prepareMcpZipPackagePlan({
      ...validPlanSpec,
      extra_entries: [
        {
          entry_path: 'staged/causal.md',
          content: 'Org A CONTROLS Org B.',
          provenance_label: STAGED_LOCAL_LABEL,
          source_id: 'STAGED-2',
          source_locator: 'staged://local/causal.md',
        },
      ],
    });
    assert.equal(badPc001.ok, false);
    assert.equal(badPc001.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');

    // Refuses path traversal in extra_entries
    const badTraversal = await prepareMcpZipPackagePlan({
      ...validPlanSpec,
      extra_entries: [
        {
          entry_path: '../etc/passwd',
          content: 'hello',
          provenance_label: STAGED_LOCAL_LABEL,
          source_id: 'STAGED-3',
          source_locator: 'staged://local/x',
        },
      ],
    });
    assert.equal(badTraversal.ok, false);
    assert.equal(badTraversal.reason_code, 'REFUSED_UNSAFE_ZIP_ENTRY_PATH');

    // Refuses duplicate ZIP entry path
    const badDup = await prepareMcpZipPackagePlan({
      ...validPlanSpec,
      extra_entries: [
        {
          entry_path: 'skills.md',
          content: 'overwrite attempt',
          provenance_label: STAGED_LOCAL_LABEL,
          source_id: 'STAGED-4',
          source_locator: 'staged://local/skills.md',
        },
      ],
    });
    assert.equal(badDup.ok, false);
    assert.equal(badDup.reason_code, 'REFUSED_DUPLICATE_ZIP_ENTRY_PATH');
  });

  await t.test('Runtime wiring: server.ts and PromptWindowPage.tsx execute Step 4 handlers directly', () => {
    const serverSrc = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    assert.match(serverSrc, /enforceBoundaryOperation/);
    assert.match(serverSrc, /assertNotVeritasSourceIdentity/);
    assert.match(serverSrc, /evaluatePreflightShadowSync/);
    assert.match(serverSrc, /REFUSED_DIGITAL_TWIN_SIGNER_PROHIBITED/);
    assert.match(serverSrc, /boundary_attestation/);
    assert.match(serverSrc, /veritas_identity_guard/);
    assert.match(serverSrc, /preflight_shadow/);

    const promptPageSrc = fs.readFileSync(
      new URL('../src/pages/PromptWindowPage.tsx', import.meta.url),
      'utf8'
    );
    assert.match(promptPageSrc, /getCoordinationEntries/);
    assert.match(promptPageSrc, /recordCoordinationEntry/);
    assert.match(promptPageSrc, /clearCoordinationEntries/);
    assert.match(promptPageSrc, /runDigitalTwinPreflightShadow/);
    assert.match(promptPageSrc, /prepareMcpZipPackagePlan/);
  });
});
