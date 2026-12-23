/* Local Prompt Window staging contract. No provider or canonical writes. */
(function (root) {
  "use strict";
  const isPdf = (entry) => String(entry.type || "").toLowerCase() === "application/pdf" ||
    String(entry.name || "").toLowerCase().endsWith(".pdf");

  function executionPolicy(requested, files) {
    const blocked = files.some(isPdf);
    return { requested: Boolean(requested), blocked, effective: Boolean(requested) && !blocked };
  }

  async function sha256(bytes) {
    if (!root.crypto || !root.crypto.subtle) throw new Error("SHA-256 unavailable; staging refused.");
    const digest = await root.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, "0")).join("");
  }

  async function stage({ prompt, files, searchRequested, codeRequested }) {
    if (typeof prompt !== "string" || !Array.isArray(files)) throw new TypeError("Invalid staging input.");
    if (!prompt.trim() && !files.length) throw new Error("Empty staging input.");
    const policy = executionPolicy(codeRequested, files);
    if (policy.blocked) throw new Error("PDF ingestion unsupported; remove PDF to stage.");
    if (files.length > 20) throw new Error("Maximum 20 attachments.");
    let total = 0;
    const attachments = [];
    for (const entry of files) {
      if (!entry.file || typeof entry.file.arrayBuffer !== "function") {
        throw new Error("Unresolved file reference; attach actual file bytes.");
      }
      const size = entry.file.size;
      if (!Number.isSafeInteger(size) || size < 0 || (total += size) > 20 * 1024 * 1024) {
        throw new Error("Attachment size limit exceeded.");
      }
      const bytes = await entry.file.arrayBuffer();
      if (bytes.byteLength !== size) throw new Error("Attachment size mismatch.");
      attachments.push({
        name: String(entry.name), type: String(entry.type), size,
        sha256: await sha256(bytes), bytes: new Uint8Array(bytes)
      });
    }
    const promptSha256 = await sha256(new TextEncoder().encode(prompt));
    if (typeof root.crypto.randomUUID !== "function") throw new Error("Secure run ID unavailable.");
    return {
      id: "STAGE-OP-" + root.crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      prompt, promptSha256, attachments,
      searchRequested: Boolean(searchRequested),
      codeRequested: policy.requested, codeEffective: policy.effective,
      status: "LOCAL_STAGED_ONLY", providerDispatch: "NOT_RUN", canonicalWrites: 0
    };
  }
  const api = Object.freeze({ executionPolicy, stage });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MusePromptRuntime = api;
})(globalThis);
