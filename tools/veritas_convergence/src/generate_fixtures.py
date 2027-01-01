#!/usr/bin/env python3
"""Generate deterministic fixture PDFs for testing ingestion, II-IX refusal, and OCR gating."""
from __future__ import annotations

import argparse
from pathlib import Path

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas


def create_partial_refusal_pdf(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(path), pagesize=letter, invariant=1)
    c.setTitle("Veritas Convergence Sample Fixture (Partial)")
    c.setAuthor("Libertas Validation Fixture")
    c.setFont("Helvetica-Bold", 14)
    c.drawString(72, 740, "VERITAS CONVERGENCE DOSSIER — FIXTURE")
    c.setFont("Helvetica", 11)
    c.drawString(72, 710, "SECTION I. EXECUTIVE OVERVIEW AND VERIFICATION SCOPE")
    c.drawString(72, 690, "This permitted Section I fixture validates SHA-256 source hashing,")
    c.drawString(72, 675, "fallback PDF text extraction, deterministic chunk indexing, and")
    c.drawString(72, 660, "static gh-pages landing integration without server-side secrets.")
    c.drawString(72, 620, "SECTION II. TECHNICAL ARCHITECTURE [ACCESS REFUSED]")
    c.drawString(72, 600, "SECTION III. VERIFICATION LEDGER [ACCESS REFUSED]")
    c.showPage()
    c.save()
    return path


def create_ocr_needed_pdf(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(path), pagesize=letter, invariant=1)
    c.setTitle("Veritas OCR-Needed Fixture")
    c.setAuthor("Libertas Validation Fixture")
    # Draw vector box without extractable text layer to trigger OCR-needed gating
    c.rect(72, 500, 468, 200, stroke=1, fill=0)
    c.showPage()
    c.save()
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate deterministic sample fixture PDFs.")
    parser.add_argument("--out-dir", type=Path, required=True)
    args = parser.parse_args()
    p1 = create_partial_refusal_pdf(args.out_dir / "sample_veritas_partial.pdf")
    p2 = create_ocr_needed_pdf(args.out_dir / "sample_ocr_needed.pdf")
    print(f"GENERATED: {p1} ({p1.stat().st_size} bytes)")
    print(f"GENERATED: {p2} ({p2.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
