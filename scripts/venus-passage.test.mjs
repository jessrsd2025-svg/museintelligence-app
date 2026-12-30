// Node 24 + unzip. Run the generated local stdio server with only a public snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateStep5McpBundle } from '../src/utils/step5McpBundleGenerator.ts';
import { readVenusPassage, venusQuery, venusDraft } from '../src/utils/venusPassage.ts';

test('Venus · one source across bilingual drafts, graph_read and bundle verification', async t => {
  const source = await readVenusPassage();
  const bundle = await generateStep5McpBundle({
    fixed_snapshot_utc: source.retrieval_timestamp,
    prompt: venusDraft('en', source),
    jessrsd_svg_inputs: [source]
  });
  assert.ok(bundle.ok, bundle.message);
  const cwd = mkdtempSync(join(tmpdir(),'venus-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  writeFileSync(join(cwd,'snapshot.zip'),bundle.zip_binary.bytes);
  execFileSync('unzip',['-q','snapshot.zip'],{cwd});
  function call(name,args) {
    const input = JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})+'\n';
    const raw = execFileSync(process.execPath,['mcp-server.mjs'],{cwd,input,env:{},encoding:'utf8',timeout:5000});
    const response = JSON.parse(raw);
    return JSON.parse(response.result.content[0].text);
  }
  const read = call('graph_read',venusQuery);
  assert.equal(read.status,'PASS');
  assert.equal(read.canonical_writes,0);
  assert.equal(read.veritas_native_mcp_status,'UNVERIFIED');
  const hits = read.provenance_buckets.jessrsd_svg_hits;
  assert.equal(hits.count,1);
  for(const key of ['source_id','source_locator','content','commit_sha','retrieval_timestamp']) {
    assert.equal(hits.items[0][key],source[key]);
  }
  for(const lang of ['en','hi']) {
    const draft = venusDraft(lang,source);
    assert.ok(draft.includes(hits.items[0].content) && draft.includes(hits.items[0].source_locator));
  }
  assert.equal(call('graph_read',{...venusQuery,query:'absent-example-123'}).provenance_buckets.jessrsd_svg_hits.count,0);
  assert.equal(call('graph_read',{...venusQuery,query:'CONTROLS'}).status,'HOLD');
  const verify = () => call('provenance_verify',{entry_path:'bundle-data.json'});
  assert.equal(verify().all_digests_verified,true);
  appendFileSync(join(cwd,'bundle-data.json'),' ');
  assert.equal(verify().status,'HOLD');
});
