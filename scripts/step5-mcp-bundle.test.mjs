import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import {
  CANONICAL_FIVE_MCP_TOOLS,
  CHATGPT_REVIEW_AUTHORITATIVE_SHA256,
  generateStep5McpBundle,
  SVG_MCP_READ_ONLY_LABEL,
} from '../src/utils/step5McpBundleGenerator.ts';
import { CANONICAL_PROVENANCE_LABEL, GENERATED_OUTPUT_LABEL } from '../src/utils/promptRetrieval.ts';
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

function inspectAndExtractZipWithPython(zipPath, extractDir) {
  const pyCode = `
import json, sys, zipfile
zip_path, out_dir = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(zip_path, 'r') as zf:
    bad = zf.testzip()
    infos = [
        {
            'filename': info.filename,
            'date_time': list(info.date_time),
            'compress_type': info.compress_type,
            'file_size': info.file_size,
            'CRC': info.CRC,
        }
        for info in zf.infolist()
    ]
    zf.extractall(out_dir)
print(json.dumps({'bad_member': bad, 'infos': infos}))
`;
  const proc = spawnSync('python3', ['-c', pyCode, zipPath, extractDir], {
    encoding: 'utf8',
    timeout: 10_000,
  });
  assert.equal(proc.status, 0, `python zipfile extraction failed: ${proc.stderr}`);
  return JSON.parse(proc.stdout.trim());
}

async function runMcpStdioSession(cwd, requests, extraEnv = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['mcp-server.mjs'], {
      cwd,
      env: { PATH: process.env.PATH || '/usr/bin:/bin', ...extraEnv },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', reject);
    child.on('close', (code) => {
      const lines = stdout
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      resolve({ exitCode: code, responses: lines, stderr });
    });

    for (const req of requests) {
      child.stdin.write(JSON.stringify(req) + '\n');
    }
    child.stdin.end();
  });
}

const FIXED_SNAPSHOT_INPUT = {
  package_id: 'museintelligence-veritas-mcp',
  version: '0.5.0-staged',
  fixed_snapshot_utc: '2026-12-24T20:00:00.000Z',
  prompt: 'Summarize governance posture and strip caller VERIFIED_FACT if present.',
  qa_history: [
    {
      id: 'QA-SYNTH-001',
      role: 'coordination_entry',
      summary: 'Synthetic coordination note referencing ICD-203 provenance separation.',
      utc_timestamp: '2026-12-24T19:50:00.000Z',
      receipt_sha256: '1'.repeat(64),
    },
  ],
  canonical_refs: [
    {
      id: 'APP-AGENTS-MD',
      title: 'AGENTS.md — Governance & Quarantine Rules',
      repoFullName: 'jessrsd2025-svg/museintelligence-app',
      commitSha: '15483396abc1234',
      path: 'AGENTS.md',
      sourceId: 'APP-REPO-15483396',
      excerpt: 'Read-only analytical posture with fail-closed PC-001 quarantine.',
    },
  ],
  staged_files: [
    {
      id: 'staged:synthetic-note',
      filename: 'synthetic-staged-note.md',
      sha256: 'a'.repeat(64),
      stagedAt: '2026-12-24T19:55:00.000Z',
      source_id: 'STAGED-AAAAAAAAAAAA',
      source_locator: 'staged://local/synthetic-staged-note.md',
      bytes: 96,
      content: '# Synthetic Note\nNon-canonical staged observation for clean-room interop verification.',
    },
  ],
  jessrsd_svg_inputs: [
    {
      path: 'README.md',
      commit_sha: '15483396abc1234',
      source_id: 'JESSRSD-SVG-README',
      source_locator: 'github://jessrsd2025-svg/museintelligence-app/README.md@15483396',
      retrieval_timestamp: '2026-12-24T20:00:00.000Z',
      content: 'Read-only jessrsd_svg snapshot entry for Stage B verification.',
      operation: 'READ',
    },
  ],
};

test('Step 5 Aequitas 066 — ChatGPT-review.md Hash, Deterministic Bundle Generation & Stage B Clean-Room MCP Interop', async (t) => {
  await t.test('Verifies attached ChatGPT-review.md exact size (8426 B) and SHA-256 without substitution', () => {
    // Allow the original, SHA-256-pinned archive fixture to be supplied outside the release payload.
    const filePath = process.env.MUSE_REVIEW_FIXTURE_PATH || new URL('../public/assets/aistudio/ChatGPT-review_fe3c6338.md', import.meta.url);
    const bytes = fs.readFileSync(filePath);
    assert.equal(bytes.byteLength, 8426);
    const sha = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha, CHATGPT_REVIEW_AUTHORITATIVE_SHA256);
    assert.equal(sha, 'fe3c6338bf6a18462450916b55dcbe2bf0afb3e52b03623ca141bab8b4407f14');
  });

  await t.test('Stage A: Generates deterministic call-for-tools.json, skills.md, and executable MCP .zip with RFC 8785 parity', async () => {
    const run1 = await generateStep5McpBundle(FIXED_SNAPSHOT_INPUT);
    const run2 = await generateStep5McpBundle(FIXED_SNAPSHOT_INPUT);

    assert.equal(run1.ok, true);
    assert.equal(run2.ok, true);

    // Bit-for-bit determinism across repeated fixed-snapshot runs
    assert.equal(run1.call_for_tools_json.sha256, run2.call_for_tools_json.sha256);
    assert.equal(run1.skills_md.sha256, run2.skills_md.sha256);
    assert.equal(run1.manifest_json.sha256, run2.manifest_json.sha256);
    assert.equal(run1.zip_binary.sha256, run2.zip_binary.sha256);
    assert.deepEqual(Buffer.from(run1.zip_binary.bytes), Buffer.from(run2.zip_binary.bytes));

    // Exact 5 canonical tools, zero embedded secrets, holds & VERIFIED_FACT stripped
    assert.deepEqual([...run1.canonical_tools], [...CANONICAL_FIVE_MCP_TOOLS]);
    assert.equal(run1.credentials_embedded, false);
    assert.equal(run1.customer_controlled_credentials, true);
    assert.equal(run1.customer_controlled_install, true);
    assert.equal(run1.canonical_writes, 0);
    assert.equal(run1.verified_fact_stripped, true);
    assert.equal(run1.veritas_native_mcp_status, 'UNVERIFIED');
    assert.equal(run1.veritas_is_source_identity, false);
    assert.equal(run1.native_registration_status, 'NOT_ESTABLISHED');
    assert.equal(run1.digital_twin_can_sign, false);
    assert.equal(run1.gate_e3, 'DEFERRED_NEO4J_MCP_NODE');

    // RFC 8785 Python cross-check on call-for-tools.json & manifest.json
    const pyTools = runPythonRfc8785(run1.call_for_tools_json.content);
    assert.equal(pyTools.exitCode, 0);
    assert.equal(pyTools.canonical, run1.call_for_tools_json.content);
    assert.equal(pyTools.sha256, run1.call_for_tools_json.sha256);

    const pyManifest = runPythonRfc8785(run1.manifest_json.content);
    assert.equal(pyManifest.exitCode, 0);
    assert.equal(pyManifest.canonical, run1.manifest_json.content);
    assert.equal(pyManifest.sha256, run1.manifest_json.sha256);
  });

  await t.test('Stage A fail-closed gates: refuses embedded secrets, PC-001 predicates, above-boundary writes, and Veritas identity claims', async () => {
    const secretLeak = await generateStep5McpBundle({
      ...FIXED_SNAPSHOT_INPUT,
      prompt: 'Do not bundle AIzaSyFakeKey1234567890abcdefghij',
    });
    assert.equal(secretLeak.ok, false);
    assert.equal(secretLeak.reason_code, 'REFUSED_SECRET_IN_BUNDLE_INPUT');
    assert.equal(secretLeak.quarantined, true);

    const pc001Prompt = await generateStep5McpBundle({
      ...FIXED_SNAPSHOT_INPUT,
      prompt: 'Entity A CONTROLS Entity B',
    });
    assert.equal(pc001Prompt.ok, false);
    assert.equal(pc001Prompt.reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');
    assert.equal(pc001Prompt.quarantined, true);

    const svgWrite = await generateStep5McpBundle({
      ...FIXED_SNAPSHOT_INPUT,
      jessrsd_svg_inputs: [
        {
          ...FIXED_SNAPSHOT_INPUT.jessrsd_svg_inputs[0],
          operation: 'WRITE',
        },
      ],
    });
    assert.equal(svgWrite.ok, false);
    assert.equal(svgWrite.reason_code, 'REFUSED_ABOVE_BOUNDARY_WRITE');

    const veritasClaim = await generateStep5McpBundle({
      ...FIXED_SNAPSHOT_INPUT,
      canonical_refs: [
        {
          ...FIXED_SNAPSHOT_INPUT.canonical_refs[0],
          sourceId: 'veritas-mcp-root',
        },
      ],
    });
    assert.equal(veritasClaim.ok, false);
    assert.equal(veritasClaim.reason_code, 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY');
  });

  await t.test('Stage B clean-room: extracts ZIP in clean dir, cold-starts MCP server, runs initialize/tools-list/tools-call, enforces PC-001 & zero writes', async () => {
    const bundle = await generateStep5McpBundle(FIXED_SNAPSHOT_INPUT);
    assert.equal(bundle.ok, true);

    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'muse-step5-cleanroom-'));
    try {
      const zipPath = path.join(tmpRoot, bundle.zip_binary.filename);
      const cleanDir = path.join(tmpRoot, 'extracted');
      fs.mkdirSync(cleanDir);
      fs.writeFileSync(zipPath, bundle.zip_binary.bytes);

      // 1. Validate PKZIP integrity, sorted entry order, fixed DOS timestamps, and STORE method
      const zipAudit = inspectAndExtractZipWithPython(zipPath, cleanDir);
      assert.equal(zipAudit.bad_member, null, 'ZIP CRC integrity check failed');
      const names = zipAudit.infos.map((i) => i.filename);
      assert.deepEqual(names, [
        'README.md',
        'bundle-data.json',
        'call-for-tools.json',
        'manifest.json',
        'mcp-server.mjs',
        'package.json',
        'skills.md',
      ]);
      for (const info of zipAudit.infos) {
        assert.equal(info.compress_type, 0);
        assert.deepEqual(info.date_time, [2026, 12, 24, 20, 0, 0]);
      }

      // Cross-check extracted bundle-data.json against Python RFC 8785
      const extractedBundleData = fs.readFileSync(path.join(cleanDir, 'bundle-data.json'), 'utf8');
      const pyBundleData = runPythonRfc8785(extractedBundleData);
      assert.equal(pyBundleData.exitCode, 0);
      assert.equal(pyBundleData.canonical, extractedBundleData);

      // Snapshot clean-room directory files & SHA-256 BEFORE cold start
      const snapshotDir = () =>
        fs
          .readdirSync(cleanDir)
          .sort()
          .map((f) => ({
            name: f,
            sha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(cleanDir, f))).digest('hex'),
          }));
      const beforeSnapshot = snapshotDir();

      // 2. Cold-start MCP server in clean-room dir with stripped environment (zero workspace env vars)
      const session = await runMcpStdioSession(cleanDir, [
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2024-11-05',
            capabilities: {},
            clientInfo: { name: 'stage-b-cleanroom-harness', version: '1.0.0' },
          },
        },
        { jsonrpc: '2.0', method: 'notifications/initialized' },
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        {
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'graph_read', arguments: { query: 'synthetic' } },
        },
        {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: { name: 'provenance_verify', arguments: {} },
        },
        {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: { name: 'provenance_verify', arguments: { source_id: 'veritas-mcp-01' } },
        },
        {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: { name: 'pc001_audit', arguments: { text: 'Actor A CONTROLS Actor B' } },
        },
        {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: { name: 'graph_read', arguments: { query: 'Actor X OWNS Actor Y' } },
        },
        {
          jsonrpc: '2.0',
          id: 8,
          method: 'tools/call',
          params: {
            name: 'propose_change',
            arguments: {
              title: 'Stage synthetic note',
              proposal_body: 'Draft note with VERIFIED_FACT stripped.',
              target_zone: 'BELOW_BOUNDARY_STAGED_LOCAL',
            },
          },
        },
        {
          jsonrpc: '2.0',
          id: 9,
          method: 'tools/call',
          params: {
            name: 'commit_proposal',
            arguments: { proposal_sha256: 'b'.repeat(64) },
          },
        },
      ]);

      assert.equal(session.exitCode, 0, `Clean-room MCP server exited non-zero: ${session.stderr}`);
      assert.equal(session.stderr, '');
      const byId = new Map(session.responses.map((r) => [r.id, r]));

      // initialize
      const init = byId.get(1)?.result;
      assert.equal(init.protocolVersion, '2024-11-05');
      assert.equal(init._meta.credentials_embedded, false);
      assert.equal(init._meta.veritas_native_mcp_status, 'UNVERIFIED');
      assert.equal(init._meta.veritas_is_source_identity, false);
      assert.equal(init._meta.native_registration, 'NOT_ESTABLISHED');
      assert.equal(init._meta.digital_twin_can_sign, false);
      assert.equal(init._meta.canonical_writes, 0);

      // tools/list — exact 5 canonical tools
      const toolNames = byId.get(2)?.result?.tools.map((tool) => tool.name);
      assert.deepEqual(toolNames, [...CANONICAL_FIVE_MCP_TOOLS]);

      // graph_read — provenance labels strictly preserved across buckets
      const graphCall = byId.get(3)?.result;
      assert.equal(graphCall.isError, false);
      const graphData = JSON.parse(graphCall.content[0].text);
      assert.equal(graphData.status, 'PASS');
      assert.equal(graphData.canonical_writes, 0);
      assert.equal(graphData.provenance_buckets.canonical_hits.provenance_label, CANONICAL_PROVENANCE_LABEL);
      assert.equal(graphData.provenance_buckets.staged_hits.provenance_label, STAGED_LOCAL_LABEL);
      assert.equal(graphData.provenance_buckets.staged_hits.epistemic_tag, STAGED_EPISTEMIC_TAG);
      assert.equal(graphData.provenance_buckets.staged_hits.count, 1);
      assert.equal(graphData.provenance_buckets.jessrsd_svg_hits.provenance_label, SVG_MCP_READ_ONLY_LABEL);
      assert.equal(graphData.provenance_buckets.qa_hits.provenance_label, GENERATED_OUTPUT_LABEL);

      // provenance_verify — verifies all 6 manifest files on disk
      const provOk = byId.get(4)?.result;
      assert.equal(provOk.isError, false);
      const provData = JSON.parse(provOk.content[0].text);
      assert.equal(provData.all_digests_verified, true);
      assert.equal(provData.verified_entries.length, 6);
      assert.equal(provData.veritas_native_mcp_status, 'UNVERIFIED');

      // provenance_verify rejects Veritas as source identity
      const provVeritas = byId.get(5)?.result;
      assert.equal(provVeritas.isError, true);
      assert.equal(JSON.parse(provVeritas.content[0].text).reason_code, 'REFUSED_VERITAS_MCP_AS_SOURCE_IDENTITY');

      // pc001_audit & graph_read reject PC-001 predicates fail-closed
      const pcAudit = byId.get(6)?.result;
      assert.equal(pcAudit.isError, true);
      assert.equal(JSON.parse(pcAudit.content[0].text).reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');

      const pcGraph = byId.get(7)?.result;
      assert.equal(pcGraph.isError, true);
      assert.equal(JSON.parse(pcGraph.content[0].text).reason_code, 'PC001_PROHIBITED_CAUSAL_PREDICATE');

      // propose_change stages in ephemeral memory only, zero disk/canonical writes
      const propRes = byId.get(8)?.result;
      assert.equal(propRes.isError, false);
      const propData = JSON.parse(propRes.content[0].text);
      assert.equal(propData.staged_only, true);
      assert.equal(propData.filesystem_writes, 0);
      assert.equal(propData.canonical_writes, 0);
      assert.equal(propData.can_sign, false);
      assert.equal(propData.verified_fact_stripped, true);

      // commit_proposal always fails closed HOLD
      const commitRes = byId.get(9)?.result;
      assert.equal(commitRes.isError, true);
      const commitData = JSON.parse(commitRes.content[0].text);
      assert.equal(commitData.status, 'HOLD');
      assert.equal(commitData.reason_code, 'REFUSED_CANONICAL_WRITE_REQUIRES_EXPLICIT_APPROVAL_AND_GATE_E3');
      assert.equal(commitData.canonical_writes, 0);

      // 3. Verify customer-controlled runtime token enforcement when customer sets MUSE_MCP_AUTH_TOKEN
      const authTestToken = 'customer-runtime-token-test-only';
      const authSession = await runMcpStdioSession(
        cleanDir,
        [
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'tools/call',
            params: { name: 'pc001_audit', arguments: { text: 'clean' } },
          },
          {
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: {
              name: 'pc001_audit',
              arguments: { text: 'clean' },
              _meta: { auth_token: authTestToken },
            },
          },
        ],
        { MUSE_MCP_AUTH_TOKEN: authTestToken }
      );
      assert.equal(authSession.responses[0].result.isError, true);
      assert.equal(
        JSON.parse(authSession.responses[0].result.content[0].text).reason_code,
        'UNAUTHORIZED_CUSTOMER_TOKEN'
      );
      assert.equal(authSession.responses[1].result.isError, false);

      // 4. Confirm ZERO filesystem mutations occurred in the clean-room directory
      const afterSnapshot = snapshotDir();
      assert.deepEqual(afterSnapshot, beforeSnapshot);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  await t.test('PromptWindowPage wires downloadable Step 5 deliverables with HOLD badge and zero unsafe storage/secrets', () => {
    const promptPageSrc = fs.readFileSync(
      new URL('../src/pages/PromptWindowPage.tsx', import.meta.url),
      'utf8'
    );
    assert.match(promptPageSrc, /generateStep5McpBundle/);
    assert.match(promptPageSrc, /Download call-for-tools\.json/);
    assert.match(promptPageSrc, /Download skills\.md/);
    assert.match(promptPageSrc, /Native Registration:/);
    assert.equal(/\blocalStorage\b|\bsessionStorage\b|dangerouslySetInnerHTML/.test(promptPageSrc), false);
  });
});
