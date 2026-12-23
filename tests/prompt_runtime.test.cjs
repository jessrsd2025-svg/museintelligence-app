const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { stage, executionPolicy } = require("../prompt-window/runtime.js");

const file = (name, type, content) => {
  const bytes = new TextEncoder().encode(content);
  return { name, type, file: { size: bytes.length, arrayBuffer: async () => bytes.buffer.slice(0) } };
};
const digest = x => createHash("sha256").update(x).digest("hex");

test("requested toggle survives PDF block and removal", () => {
  assert.deepEqual(executionPolicy(true, [{name:"file.PDF"}]), {requested:true, blocked:true, effective:false});
  assert.deepEqual(executionPolicy(true, []), {requested:true, blocked:false, effective:true});
  assert.deepEqual(executionPolicy(false, []), {requested:false, blocked:false, effective:false});
});
test("exact prompt and attachment bytes retained with SHA-256; no claim of dispatch", async () => {
  const request = "  Exact prompt 🦉\n";
  const result = await stage({prompt:request, files:[file("a.txt","text/plain","source\n")], searchRequested:false, codeRequested:true});
  assert.equal(result.prompt, request);
  assert.equal(result.promptSha256, digest(request));
  assert.equal(result.attachments[0].sha256, digest("source\n"));
  assert.deepEqual(result.attachments[0].bytes, new TextEncoder().encode("source\n"));
  assert.equal(result.status, "LOCAL_STAGED_ONLY");
  assert.equal(result.providerDispatch, "NOT_RUN");
  assert.equal(result.canonicalWrites, 0);
  assert.equal(result.searchRequested, false);
});
test("PDF and unresolved links fail without staged receipt", async () => {
  await assert.rejects(stage({prompt:"x", files:[file("x.PDF","application/octet-stream","anything")], codeRequested:true}), /PDF/);
  await assert.rejects(stage({prompt:"x", files:[{name:"drive link", type:"application/vnd.google-apps.drive-link"}]}), /Unresolved/);
});
test("bad file size and oversized attachments fail closed", async () => {
  await assert.rejects(stage({prompt:"x", files:[{name:"a", file:{size:2, arrayBuffer:async()=>new ArrayBuffer(1)}}]}), /mismatch/);
  await assert.rejects(stage({prompt:"x", files:[{name:"a", file:{size:21*1024*1024,arrayBuffer:async()=>new ArrayBuffer(0)}}]}), /limit/);
});
test("empty input rejected", async () => {
  await assert.rejects(stage({prompt:"  ", files:[]}), /Empty/);
});
