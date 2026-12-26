import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {
  clearStagedFiles,
  formatStagedPreviewMarkdown,
  getStagedFiles,
  listStagedFiles,
  MAX_STAGED_FILE_BYTES,
  MAX_STAGED_FILES,
  MAX_STAGED_TOTAL_BYTES,
  removeStagedFile,
  sanitizeStagedFilename,
  STAGED_EPISTEMIC_TAG,
  STAGED_LOCAL_LABEL,
  stageFilesBatch,
  validateStagedFileInput,
} from '../src/utils/stagedFiles.ts';

/**
 * Minimal in-memory IDBFactory mock for deterministic offline Node tests
 * (zero browser dependencies, zero filesystem/canonical writes).
 */
function createMockIndexedDB() {
  const databases = new Map();
  const audit = { txModes: [], putCalls: 0, deleteCalls: 0, clearCalls: 0 };

  function makeRequest() {
    return {
      result: undefined,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
    };
  }

  return {
    __audit: audit,
    open(name, _version) {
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
          objectStoreNames: {
            contains(storeName) {
              return stores.has(storeName);
            },
          },
          createObjectStore(storeName, opts) {
            if (!stores.has(storeName)) {
              stores.set(storeName, { keyPath: opts?.keyPath || 'id', data: new Map() });
            }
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
                  getAll() {
                    return runOp(() => Array.from(storeObj.data.values()));
                  },
                  put(record) {
                    audit.putCalls++;
                    return runOp(() => {
                      const key = record[storeObj.keyPath];
                      storeObj.data.set(key, structuredClone(record));
                      return key;
                    });
                  },
                  delete(key) {
                    audit.deleteCalls++;
                    return runOp(() => {
                      storeObj.data.delete(key);
                      return undefined;
                    });
                  },
                  clear() {
                    audit.clearCalls++;
                    return runOp(() => {
                      storeObj.data.clear();
                      return undefined;
                    });
                  },
                };
              },
            };
            return tx;
          },
          close() {},
        };

        req.result = db;
        if (needsUpgrade && typeof req.onupgradeneeded === 'function') {
          req.onupgradeneeded();
        }
        if (typeof req.onsuccess === 'function') {
          req.onsuccess();
        }
      });
      return req;
    },
  };
}

const enc = (str) => new TextEncoder().encode(str);
const nodeSha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

test('stagedFiles offline suite (IndexedDB mock, zero canonical writes)', async (t) => {
  await t.test('accepts .md, .txt, .json, .csv UTF-8 files with deterministic SHA-256 and STAGED_LOCAL labels', async () => {
    const idb = createMockIndexedDB();
    const fixedUtc = '2026-12-25T03:15:00.000Z';
    const inputs = [
      { name: 'notes.md', bytes: enc('# Synthetic Note\n\nAll claims remain SOURCE_REPORTED.') },
      { name: 'memo.txt', bytes: enc('Plain UTF-8 memo with café symbol.') },
      { name: 'sample.json', bytes: enc('{"synthetic":true,"count":3}') },
      { name: 'metrics.csv', bytes: enc('id,value\nsyn-1,42\n') },
    ];

    const res = await stageFilesBatch(inputs, idb, fixedUtc);
    assert.equal(res.accepted.length, 4);
    assert.equal(res.rejected.length, 0);
    assert.equal(res.allStaged.length, 4);

    for (let i = 0; i < inputs.length; i++) {
      const rec = res.accepted[i];
      const expectedSha = nodeSha256(inputs[i].bytes);
      assert.equal(rec.sha256, expectedSha);
      assert.equal(rec.source_id, `STAGED-${expectedSha.slice(0, 12).toUpperCase()}`);
      assert.equal(rec.source_locator, `staged://local/${inputs[i].name}`);
      assert.equal(rec.staging_label, STAGED_LOCAL_LABEL);
      assert.equal(rec.epistemic_tag, STAGED_EPISTEMIC_TAG);
      assert.equal(rec.canonical, false);
      assert.equal(rec.retrieval_timestamp, fixedUtc);
    }
  });

  await t.test('refuses .pdf and non-allowlisted extensions fail-closed', async () => {
    const pdfRes = await validateStagedFileInput({ name: 'report.pdf', bytes: enc('plain text') });
    assert.equal(pdfRes.ok, false);
    assert.equal(pdfRes.rejection.reason_code, 'REFUSED_PDF_UNSUPPORTED');

    for (const badName of ['payload.html', 'script.js', 'image.png', 'archive.zip', 'README']) {
      const r = await validateStagedFileInput({ name: badName, bytes: enc('hello') });
      assert.equal(r.ok, false, `Expected refusal for ${badName}`);
      assert.equal(r.rejection.reason_code, 'REFUSED_UNSUPPORTED_TYPE');
    }
  });

  await t.test('sanitizes filenames by stripping path separators and traversal segments', async () => {
    assert.equal(sanitizeStagedFilename('../../etc/passwd/notes.md'), 'notes.md');
    assert.equal(sanitizeStagedFilename('C:\\Users\\analyst\\..\\secret\\draft..txt'), 'draft.txt');
    assert.equal(sanitizeStagedFilename('../../../..'), '');
    assert.equal(sanitizeStagedFilename('...hidden'), '');

    const res = await validateStagedFileInput({
      name: '../../nested/dir/audit-note.md',
      bytes: enc('# Clean audit note'),
    });
    assert.equal(res.ok, true);
    assert.equal(res.record.filename, 'audit-note.md');
    assert.equal(res.record.source_locator, 'staged://local/audit-note.md');

    const emptyName = await validateStagedFileInput({ name: '../..', bytes: enc('x') });
    assert.equal(emptyName.ok, false);
    assert.equal(emptyName.rejection.reason_code, 'REFUSED_INVALID_FILENAME');
  });

  await t.test('refuses binary content disguised with allowlisted extensions', async () => {
    const samples = [
      { name: 'fake-pdf.txt', bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]) },
      { name: 'fake-png.md', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
      { name: 'fake-zip.json', bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]) },
      { name: 'has-null.csv', bytes: new Uint8Array([0x61, 0x2c, 0x62, 0x00, 0x63]) },
    ];
    for (const sample of samples) {
      const res = await validateStagedFileInput(sample);
      assert.equal(res.ok, false);
      assert.equal(res.rejection.reason_code, 'REFUSED_BINARY_CONTENT');
    }
  });

  await t.test('refuses invalid UTF-8 byte sequences fail-closed', async () => {
    const invalidUtf8 = new Uint8Array([0x48, 0x65, 0x6c, 0x6c, 0x6f, 0xff, 0xfe]);
    const res = await validateStagedFileInput({ name: 'corrupt.txt', bytes: invalidUtf8 });
    assert.equal(res.ok, false);
    assert.equal(res.rejection.reason_code, 'REFUSED_INVALID_UTF8');
  });

  await t.test('enforces PC-001 fail-closed scan BEFORE IndexedDB persist (zero put/readwrite calls)', async () => {
    const idb = createMockIndexedDB();
    const res = await stageFilesBatch(
      [
        {
          name: 'causal-claim.md',
          bytes: enc('Entity A CONTROLS Entity B and FINANCES downstream nodes.'),
        },
      ],
      idb
    );
    assert.equal(res.accepted.length, 0);
    assert.equal(res.rejected.length, 1);
    assert.equal(res.rejected[0].reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(res.rejected[0].quarantined, true);
    assert.deepEqual(res.rejected[0].prohibited_predicates, ['CONTROLS', 'FINANCES']);
    assert.equal(res.allStaged.length, 0);
    assert.equal(idb.__audit.putCalls, 0, 'IndexedDB put must NEVER be called for PC-001 rejected file');
    assert.equal(
      idb.__audit.txModes.includes('readwrite'),
      false,
      'No readwrite IndexedDB transaction may occur for PC-001 rejected file'
    );
  });

  await t.test('exposes read-only getStagedFiles() selector with frozen records and zero mutation side effects', async () => {
    const idb = createMockIndexedDB();
    await stageFilesBatch([{ name: 'clean.md', bytes: enc('# Clean Note') }], idb);

    const priorPut = idb.__audit.putCalls;
    const priorDelete = idb.__audit.deleteCalls;
    const priorClear = idb.__audit.clearCalls;
    idb.__audit.txModes.length = 0;

    const staged = await getStagedFiles(idb);
    assert.equal(staged.length, 1);
    assert.equal(staged[0].filename, 'clean.md');
    assert.equal(Object.isFrozen(staged), true);
    assert.equal(Object.isFrozen(staged[0]), true);
    assert.deepEqual(idb.__audit.txModes, ['readonly']);
    assert.equal(idb.__audit.putCalls, priorPut);
    assert.equal(idb.__audit.deleteCalls, priorDelete);
    assert.equal(idb.__audit.clearCalls, priorClear);
  });

  await t.test('enforces 1 MB per-file cap and 5 MB total cap', async () => {
    const idb = createMockIndexedDB();
    const oversized = new Uint8Array(MAX_STAGED_FILE_BYTES + 1).fill(0x61);
    const rOver = await validateStagedFileInput({ name: 'too-big.txt', bytes: oversized });
    assert.equal(rOver.ok, false);
    assert.equal(rOver.rejection.reason_code, 'REFUSED_FILE_TOO_LARGE');

    // Stage 5 distinct 1 MB files (exact 5 MB total -> accepted), then 6th fails total cap
    const oneMb = MAX_STAGED_FILE_BYTES;
    const batch = [];
    for (let i = 0; i < 6; i++) {
      const buf = new Uint8Array(oneMb).fill(0x61 + i);
      batch.push({ name: `chunk-${i}.txt`, bytes: buf });
    }
    const res = await stageFilesBatch(batch, idb);
    assert.equal(res.accepted.length, 5);
    assert.equal(res.rejected.length, 1);
    assert.equal(res.rejected[0].reason_code, 'REFUSED_MAX_TOTAL_BYTES_EXCEEDED');
    const totalBytes = res.allStaged.reduce((s, f) => s + f.bytes, 0);
    assert.equal(totalBytes, MAX_STAGED_TOTAL_BYTES);
  });

  await t.test('enforces 25 files max cap and supports Remove + Clear Staged in IndexedDB', async () => {
    const idb = createMockIndexedDB();
    const batch = [];
    for (let i = 0; i < MAX_STAGED_FILES + 1; i++) {
      batch.push({ name: `doc-${i}.md`, bytes: enc(`Synthetic document #${i}`) });
    }
    const res = await stageFilesBatch(batch, idb);
    assert.equal(res.accepted.length, MAX_STAGED_FILES);
    assert.equal(res.rejected.length, 1);
    assert.equal(res.rejected[0].reason_code, 'REFUSED_MAX_FILES_EXCEEDED');

    // Remove single record
    const firstId = res.allStaged[0].id;
    await removeStagedFile(firstId, idb);
    const afterRemove = await listStagedFiles(idb);
    assert.equal(afterRemove.length, MAX_STAGED_FILES - 1);

    // Clear all staged records
    await clearStagedFiles(idb);
    const afterClear = await listStagedFiles(idb);
    assert.equal(afterClear.length, 0);
  });

  await t.test('fails closed when IndexedDB is unavailable (no silent localStorage fallback)', async () => {
    await assert.rejects(() => listStagedFiles(undefined), /IndexedDB is unavailable/);
    const srcText = fs.readFileSync(new URL('../src/utils/stagedFiles.ts', import.meta.url), 'utf8');
    assert.equal(/\blocalStorage\b/.test(srcText), false, 'stagedFiles.ts must not use localStorage');
  });

  await t.test('formats non-markdown previews safely for MarkdownRenderer escaping and keeps corpus/server boundaries', () => {
    const wrapped = formatStagedPreviewMarkdown({
      extension: '.txt',
      content: 'line with ``` backticks and <script>alert(1)</script>',
    });
    assert.ok(wrapped.startsWith('````text\n'));
    assert.ok(wrapped.endsWith('\n````'));

    // Verify canonical corpus count unchanged (605) and zero server upload routes added
    const appData = fs.readFileSync(new URL('../src/data/appData.ts', import.meta.url), 'utf8');
    assert.match(appData, /markdownCount:\s*21/);
    assert.match(appData, /markdownCount:\s*584/);
    const serverSrc = fs.readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
    assert.equal(
      /app\.(post|put|patch)\(\s*['"][^'"]*(upload|stage)/i.test(serverSrc),
      false,
      'server.ts must have zero upload/staging routes'
    );
  });
});
