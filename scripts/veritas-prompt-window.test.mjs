import { evaluateDigitalTwinWorkflow } from '../src/utils/digitalTwinWorkflow.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { scanPromptDispatchPC001, sanitizePromptDispatchInputs } from '../src/utils/promptRetrieval.ts';

// Offline handler tests. DOM event delivery and native IndexedDB need browser coverage.
const page = readFileSync(new URL('../src/pages/PromptWindowPage.tsx', import.meta.url), 'utf8');
const start = page.indexOf('  const handlePromptKeyDown =');
const end = page.indexOf('  const handleRunPreflightShadow =', start);
assert.ok(start >= 0 && end > start);
const handlers = stripTypeScriptTypes(page.slice(start, end));

function harness(overrides = {}) {
  const requests = [];
  const state = {
    dispatchInFlight: { current: false }, isOnline: true, promptText: 'Synthetic milestone',
    provider: 'local-fixture', model: 'offline', orgId: 'example', savedOrgStates: [],
    coordinationEntries: [], fixedSnapshotUtc: '2026-12-24T20:00:00.000Z',
    editingFiles: false, stagedLoading: false, stagedLoadError: null, selectedStagedIdSet: new Set(), maxSnapshotAgeHours: 24,
    combinedRetrieval: { canonical_hits: [], staged_hits: [] },
    scanPromptDispatchPC001, sanitizePromptDispatchInputs,
    setSubmitting: value => { state.busy = value; },
    setHoldError: value => { state.error = value; },
    setStripNotice() {}, setResult() {}, recordQuarantine() {}, setTwinReport() {},
    evaluateDigitalTwinWorkflow: async () => ({ ok: true }),
    consumePromptSessionToken: () => 'synthetic',
    fetch: async (url, options) => {
      requests.push([url, JSON.parse(options.body).prompt]);
      return { ok: false, status: 503, json: async () => ({ reason_code: 'OFFLINE_FIXTURE' }) };
    },
    ...overrides,
  };
  const { handlePromptKeyDown, handleDispatch } = runInNewContext(
    handlers + '\n({ handlePromptKeyDown, handleDispatch })', state);
  const submit = () => handleDispatch({ preventDefault() {} });
  const key = (opts = {}) => {
    let prevented = false, submitted;
    handlePromptKeyDown({
      key: 'Enter', nativeEvent: {}, preventDefault() { prevented = true; },
      currentTarget: { form: { requestSubmit() { submitted = submit(); } } }, ...opts,
    });
    return { prevented, submitted };
  };
  return { state, requests, submit, key };
}

test('textarea and submit button share the form dispatch path', () => {
  const input = page.split('<textarea').find(block => block.split('/>')[0].includes('id="prompt-input"'));
  assert.ok(input?.split('/>')[0].includes('onKeyDown={handlePromptKeyDown}'));
  assert.ok(page.includes('onSubmit={(e) => void handleDispatch(e)}'));
  assert.match(page, /<button\s+type="submit"\s+disabled=\{submitting \|\| !isOnline\}/);
});

test('plain Enter submits exactly once', async () => {
  const h = harness();
  const event = h.key();
  assert.equal(event.prevented, true);
  await event.submitted;
  assert.deepEqual(h.requests, [['/api/prompt-dispatch', 'Synthetic milestone']]);
});

test('Shift+Enter leaves newline handling to browser, modifiers and IME do not submit', () => {
  const h = harness();
  for (const options of [{ shiftKey: true }, { ctrlKey: true }, { altKey: true },
    { metaKey: true }, { key: 'a' }, { nativeEvent: { isComposing: true } },
    { nativeEvent: { keyCode: 229 } }]) {
    assert.deepEqual(h.key(options), { prevented: false, submitted: undefined });
  }
  assert.deepEqual(h.key({ repeat: true }), { prevented: true, submitted: undefined });
});

test('form submission sends once and releases the lock on a rejected response', async () => {
  const h = harness();
  await h.submit();
  assert.equal(h.requests.length, 1);
  assert.equal(h.state.error.reason_code, 'OFFLINE_FIXTURE');
  assert.equal(h.state.busy, false);
  assert.equal(h.state.dispatchInFlight.current, false);
});

test('same-tick, preflight and network duplicates are suppressed', async () => {
  const pre = Promise.withResolvers(), net = Promise.withResolvers(), sent = Promise.withResolvers();
  let starts = 0, calls = 0;
  const h = harness({
    evaluateDigitalTwinWorkflow() { starts++; return pre.promise; },
    fetch() { calls++; sent.resolve(); return net.promise; },
  });
  const first = h.submit();
  assert.equal(h.state.busy, true);
  await h.submit();
  assert.equal(h.key().submitted, undefined);
  assert.equal(starts, 1);
  pre.resolve({ ok: true });
  await sent.promise;
  await h.submit();
  assert.equal(h.key().submitted, undefined);
  net.reject(new Error('offline fixture'));
  await first;
  assert.equal(calls, 1);
  assert.equal(starts, 1);
  assert.equal(h.state.error.reason_code, 'NETWORK_ERROR');
  assert.equal(h.state.busy, false);
});

test('whitespace and offline input never dispatch', async () => {
  const h = harness({ promptText: '  \n ' });
  await h.key().submitted;
  assert.equal(h.state.error.reason_code, 'EMPTY_PROMPT');
  h.state.isOnline = false;
  h.state.promptText = 'offline';
  await h.submit();
  assert.equal(h.key().submitted, undefined);
  assert.equal(h.requests.length, 0);
});

test('preflight exception releases lock for a deliberate retry', async () => {
  const h = harness({ evaluateDigitalTwinWorkflow: async () => { throw Error('fixture'); } });
  await h.submit();
  assert.equal(h.state.error.reason_code, 'PREFLIGHT_ERROR');
  assert.equal(h.requests.length, 0);
  h.state.evaluateDigitalTwinWorkflow = async () => ({ ok: true });
  await h.submit();
  assert.equal(h.requests.length, 1);
});

const now = '2026-12-29T18:39:03.246Z';
const ago = ms => new Date(Date.parse(now) - ms).toISOString();
class TestClock extends Date {
  constructor() { super(now); }
}
const day = 86400000;
for (const [label, capturedUtc, ok] of [
  ['expired export time', '2026-12-24T20:00:00.000Z', false],
  ['fresh', ago(60000), true], ['limit', ago(day), true],
  ['over by 1 ms', ago(day+1), false], ['over by 2 s', ago(day+2000), false],
  ['future', ago(-1), false], ['invalid', 'invalid', false], ['missing', '', false],
]) {
  test('real twin with simulated network — ' + label, async () => {
    let report;
    const h = harness({
      Date: TestClock, maxSnapshotAgeHours: 48,
      combinedRetrieval: { capturedUtc, canonical_hits: [], staged_hits: [] },
      evaluateDigitalTwinWorkflow, setTwinReport: value => { report = value; },
    });
    await h.submit();
    assert.equal(report.ok, ok);
    assert.equal(report.max_snapshot_age_hours, 24);
    assert.equal(h.requests.length, Number(ok));
    if (!ok) {
      assert.equal(h.state.error.reason_code, 'BLOCKED_STALE_SNAPSHOT');
      assert.equal(h.state.error.http_status, null);
    }
  });
}

test('pending, failed or oversized attachment selection holds locally', async () => {
  for (const opts of [{editingFiles:true}, {stagedLoading:true}, {stagedLoadError:'fixture'},
    {selectedStagedIdSet:new Set([1,2,3,4,5,6])}]) {
    const h = harness(opts);
    await h.submit();
    assert.equal(h.requests.length, 0);
    assert.match(h.state.error.reason_code, /^(CONTEXT_UNAVAILABLE|ATTACHMENT_LIMIT)$/);
  }
});
