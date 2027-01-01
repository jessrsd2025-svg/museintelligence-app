#!/usr/bin/env python3
"""Build static gh-pages landing site consuming PDF ingestion manifest/receipt JSON.

Pure static output (no server-side secrets), explicitly rendering ingestion status,
extractor fallback info, OCR gate status, and Sections II-IX refusal table.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

CARRIED_RECEIPTS = [
    "AEQ-VERITAS-CONVERGENCE-20261231-009",
    "AEQ-VERITAS-HANDOFF-20261231-011",
    "AEQ-CODE-EXECUTION-20261231-012",
    "AEQ-RECEIPT-013",
]
SITE_ASSETS = (
    "index.html",
    "styles.css",
    "app.js",
    "data/chunks.json",
    "data/ingestion_receipt.json",
)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def render_index_html() -> str:
    return """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Veritas Convergence — Live gh-pages Landing</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <main class="container">
    <header>
      <h1>Veritas Convergence Landing</h1>
      <p class="subtitle">Local review only. Deployment disabled.</p>
    </header>

    <section id="status-banner" class="card banner" role="status" aria-live="polite">
      Loading manifest and ingestion receipt...
    </section>

    <section class="card">
      <h2>Ingestion &amp; Transport Summary</h2>
      <dl id="meta-grid" class="meta-grid"></dl>
    </section>

    <section class="card">
      <h2>Section Audit (Sections I&ndash;IX)</h2>
      <table>
        <thead>
          <tr><th>Section</th><th>Status</th><th>Chunks</th><th>Audit Reason</th></tr>
        </thead>
        <tbody id="section-audit-body"></tbody>
      </table>
    </section>

    <section class="card">
      <h2>Ingested Content (Permitted Section I Only)</h2>
      <ul id="chunk-list" class="chunk-list"></ul>
    </section>
  </main>
  <script src="./app.js" defer></script>
</body>
</html>
"""


def render_styles_css() -> str:
    return """:root {
  --bg: #0f172a;
  --card: #1e293b;
  --text: #e2e8f0;
  --muted: #94a3b8;
  --warn: #f59e0b;
  --ok: #22c55e;
  --refused: #ef4444;
  --border: #334155;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
.container { max-width: 960px; margin: 0 auto; padding: 2rem 1rem; }
.subtitle { color: var(--muted); margin-top: 0.25rem; }
.card { background: var(--card); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; margin-bottom: 1.25rem; }
.banner { border-left: 4px solid var(--warn); font-weight: 600; }
.meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem; margin: 0; }
.meta-grid dt { color: var(--muted); font-size: 0.85rem; }
.meta-grid dd { margin: 0.15rem 0 0; font-family: ui-monospace, monospace; word-break: break-all; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 0.5rem; border-bottom: 1px solid var(--border); font-size: 0.92rem; }
.badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.8rem; font-weight: 700; }
.badge-INGESTED { background: rgba(34, 197, 94, 0.2); color: var(--ok); }
.badge-REFUSED { background: rgba(239, 68, 68, 0.2); color: var(--refused); }
.badge-OCR_REQUIRED_NOT_RUN { background: rgba(245, 158, 11, 0.2); color: var(--warn); }
.chunk-list { list-style: none; padding: 0; margin: 0; }
.chunk-list li { border: 1px solid var(--border); border-radius: 6px; padding: 0.75rem; margin-bottom: 0.75rem; }
.chunk-meta { color: var(--muted); font-family: ui-monospace, monospace; font-size: 0.8rem; margin-bottom: 0.35rem; }
"""


def render_app_js() -> str:
    return """// Static gh-pages landing renderer (no secrets; consumes relative JSON receipts)
async function loadJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  return res.json();
}

function addMeta(dl, label, value) {
  const wrap = document.createElement('div');
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  wrap.append(dt, dd);
  dl.appendChild(wrap);
}

async function boot() {
  const banner = document.getElementById('status-banner');
  const metaGrid = document.getElementById('meta-grid');
  const auditBody = document.getElementById('section-audit-body');
  const chunkList = document.getElementById('chunk-list');

  const [manifest, receipt, chunksDoc] = await Promise.all([
    loadJson('./manifest.json'),
    loadJson('./data/ingestion_receipt.json'),
    loadJson('./data/chunks.json')
  ]);

  banner.textContent =
    `Status: ${receipt.overall_status} | Ingested: ${receipt.sections_ingested.join(', ') || 'NONE'} | ` +
    `Refused (Preserved): ${receipt.sections_refused.join(', ')} | OCR Gate: ${receipt.ocr_gate.gate_status}`;

  metaGrid.innerHTML = '';
  addMeta(metaGrid, 'Upstream transport (disabled)', manifest.deployment_transport);
  addMeta(metaGrid, 'Input Origin', receipt.input_origin);
  addMeta(metaGrid, 'Extractor Engine', `${receipt.extractor_engine} (${receipt.extractor_version})`);
  addMeta(metaGrid, 'Source PDF SHA-256', receipt.source_sha256);
  addMeta(metaGrid, 'OCR Executed', String(receipt.ocr_gate.ocr_executed));
  addMeta(metaGrid, 'Carried Receipts', manifest.carried_receipts.join(', '));

  auditBody.innerHTML = '';
  for (const sec of ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']) {
    const info = receipt.section_audit[sec];
    const tr = document.createElement('tr');
    const tdSec = document.createElement('td');
    tdSec.textContent = `Section ${sec}`;
    const tdStatus = document.createElement('td');
    const span = document.createElement('span');
    span.className = `badge badge-${info.status}`;
    span.textContent = info.status;
    tdStatus.appendChild(span);
    const tdCount = document.createElement('td');
    tdCount.textContent = String(info.chunk_count);
    const tdReason = document.createElement('td');
    tdReason.textContent = info.reason;
    tr.append(tdSec, tdStatus, tdCount, tdReason);
    auditBody.appendChild(tr);
  }

  chunkList.innerHTML = '';
  if (!chunksDoc.chunks.length) {
    const li = document.createElement('li');
    li.textContent = 'No ingested chunks available (see OCR gate or section audit above).';
    chunkList.appendChild(li);
    return;
  }
  for (const chunk of chunksDoc.chunks) {
    const li = document.createElement('li');
    const meta = document.createElement('div');
    meta.className = 'chunk-meta';
    meta.textContent = `${chunk.chunk_id} | Section ${chunk.section} | SHA-256: ${chunk.sha256}`;
    const body = document.createElement('div');
    body.textContent = chunk.text;
    li.append(meta, body);
    chunkList.appendChild(li);
  }
}

if (typeof document !== 'undefined') {
  boot().catch(err => {
    const banner = document.getElementById('status-banner');
    if (banner) banner.textContent = `Landing load error: ${err.message}`;
  });
}
"""


def build_site(site_dir: Path) -> dict:
    receipt_path = site_dir / "data/ingestion_receipt.json"
    chunks_path = site_dir / "data/chunks.json"
    if not receipt_path.is_file() or not chunks_path.is_file():
        raise FileNotFoundError("Missing ingestion outputs in site_dir/data/ (run pdf_ingest.py first).")

    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    (site_dir / "index.html").write_text(render_index_html(), encoding="utf-8")
    (site_dir / "styles.css").write_text(render_styles_css(), encoding="utf-8")
    (site_dir / "app.js").write_text(render_app_js(), encoding="utf-8")

    asset_hashes: dict[str, str] = {}
    for rel in sorted(SITE_ASSETS):
        fp = site_dir / rel
        if not fp.is_file() or fp.stat().st_size == 0:
            raise RuntimeError(f"Missing or empty static site asset: {rel}")
        asset_hashes[rel] = sha256_bytes(fp.read_bytes())

    manifest = {
        "schema_version": "1.0",
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "carried_receipts": CARRIED_RECEIPTS,
        "deployment_transport": "ZIP_API_NO_SSL_CHECKOUT",
        "static_only_no_secrets": True,
        "input_origin": receipt["input_origin"],
        "ingestion_status": receipt["overall_status"],
        "extractor_engine": receipt["extractor_engine"],
        "ocr_gate": receipt["ocr_gate"],
        "sections_ingested": receipt["sections_ingested"],
        "sections_refused": receipt["sections_refused"],
        "assets_sha256": asset_hashes,
    }
    (site_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True), encoding="utf-8")
    return manifest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build static gh-pages landing site from ingestion outputs.")
    parser.add_argument("--site-dir", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        manifest = build_site(args.site_dir)
        print(json.dumps(manifest, indent=2, sort_keys=True))
        return 0
    except Exception as exc:
        print(f"BUILD_SITE_ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
