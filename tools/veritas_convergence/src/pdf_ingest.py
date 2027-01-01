#!/usr/bin/env python3
"""PDF ingestion pipeline with PyMuPDF primary path, pypdf/PyPDF2 fallback,
explicit Section II-IX refusal preservation, and OCR-needed detection/gating.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

CARRIED_RECEIPTS = [
    "AEQ-VERITAS-CONVERGENCE-20261231-009",
    "AEQ-VERITAS-HANDOFF-20261231-011",
    "AEQ-CODE-EXECUTION-20261231-012",
    "AEQ-RECEIPT-013",
]
EXPECTED_SECTIONS = ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX")
REFUSED_POLICY_SECTIONS = frozenset({"II", "III", "IV", "V", "VI", "VII", "VIII", "IX"})
MIN_TEXT_CHARS_PER_PAGE_FOR_NON_OCR = 25

REFUSAL_RE = re.compile(
    r"(ACCESS\s+REFUSED|REDACTED|PERMISSION\s+DENIED|RESTRICTED|UNAVAILABLE|REFUSED)",
    re.IGNORECASE,
)
# Only an explicit Section I may open the permitted range. Short Roman
# headings can end that range, never reopen it. Keep matching line-local.
SECTION_HEADER_RE = re.compile(
    r"^[^\S\n]*(?:(?:SECTION[^\S\n]+)(I|II|III|IV|V|VI|VII|VIII|IX)"
    r"|\(?(II|III|IV|V|VI|VII|VIII|IX))\b[.\t :()–—-]*(.*)$",
    re.IGNORECASE | re.MULTILINE,
)
AMBIGUOUS_RE = re.compile(
    r"^\s*(?:section\b|\(?[1-9]\b|[Ⅰ-Ⅸ]\b|\(?I[.)\-:])|\bsection\s+(?:[2-9]|[IVX]{2,})\b",
    re.IGNORECASE | re.MULTILINE,
)


class PDFIngestionError(RuntimeError):
    """Raised on fatal PDF intake or extraction failures."""


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _extract_with_pymupdf(pdf_path: Path) -> dict[str, Any]:
    fitz = importlib.import_module("fitz")
    doc = fitz.open(str(pdf_path))
    try:
        if doc.is_encrypted:
            raise PDFIngestionError("PDF_ENCRYPTED: document is password-protected/encrypted.")
        meta = {k: str(v) for k, v in (doc.metadata or {}).items() if v}
        pages = []
        for idx in range(len(doc)):
            page = doc.load_page(idx)
            text = page.get_text("text") or ""
            image_count = len(page.get_images(full=True))
            pages.append(
                {
                    "page_number": idx + 1,
                    "char_count": len(text.strip()),
                    "image_count": image_count,
                    "text": text,
                }
            )
        return {
            "engine": "PyMuPDF",
            "engine_version": getattr(fitz, "__doc__", "unknown").split()[1] if getattr(fitz, "__doc__", None) else "unknown",
            "metadata": meta,
            "page_count": len(doc),
            "pages": pages,
        }
    finally:
        doc.close()


def _extract_with_pypdf_like(pdf_path: Path, module_name: str) -> dict[str, Any]:
    mod = importlib.import_module(module_name)
    reader = mod.PdfReader(str(pdf_path))
    if getattr(reader, "is_encrypted", False):
        raise PDFIngestionError("PDF_ENCRYPTED: document is password-protected/encrypted.")
    raw_meta = getattr(reader, "metadata", None) or {}
    meta = {str(k).lstrip("/"): str(v) for k, v in raw_meta.items() if v is not None}
    pages = []
    for idx, page in enumerate(reader.pages):
        try:
            text = page.extract_text() or ""
        except Exception as exc:
            raise PDFIngestionError(f"PAGE_EXTRACTION_FAILED on page {idx + 1}: {exc}") from exc
        image_count = 0
        try:
            xobj = page.get("/Resources", {}).get("/XObject", {})
            if hasattr(xobj, "get_object"):
                xobj = xobj.get_object()
            if isinstance(xobj, dict):
                for obj in xobj.values():
                    resolved = obj.get_object() if hasattr(obj, "get_object") else obj
                    if isinstance(resolved, dict) and resolved.get("/Subtype") == "/Image":
                        image_count += 1
        except Exception:
            image_count = 0
        pages.append(
            {
                "page_number": idx + 1,
                "char_count": len(text.strip()),
                "image_count": image_count,
                "text": text,
            }
        )
    return {
        "engine": module_name,
        "engine_version": getattr(mod, "__version__", "unknown"),
        "metadata": meta,
        "page_count": len(reader.pages),
        "pages": pages,
    }


def extract_pdf_with_fallback(pdf_path: Path, preferred_order: tuple[str, ...] = ("fitz", "pypdf", "PyPDF2")) -> dict[str, Any]:
    """Try PyMuPDF (fitz) primary, then pypdf fallback, then PyPDF2 runtime fallback."""
    attempted: list[dict[str, str]] = []
    for candidate in preferred_order:
        try:
            if candidate == "fitz":
                result = _extract_with_pymupdf(pdf_path)
            elif candidate in ("pypdf", "PyPDF2"):
                result = _extract_with_pypdf_like(pdf_path, candidate)
            else:
                raise ValueError(f"Unsupported PDF engine: {candidate}")
            result["fallback_chain_attempted"] = attempted + [{"engine": candidate, "outcome": "SUCCESS"}]
            return result
        except ModuleNotFoundError as exc:
            attempted.append({"engine": candidate, "outcome": f"UNAVAILABLE ({exc})"})
            continue
        except PDFIngestionError:
            raise
        except Exception as exc:
            attempted.append({"engine": candidate, "outcome": f"ERROR ({exc})"})
            raise PDFIngestionError(f"PDF_CORRUPT_OR_UNREADABLE via {candidate}: {exc}") from exc

    raise PDFIngestionError(f"NO_PDF_ENGINE_AVAILABLE: attempted={attempted}")


def chunk_text(text: str, max_chars: int = 220) -> list[str]:
    words = text.split()
    chunks: list[str] = []
    buf: list[str] = []
    for word in words:
        if buf and sum(len(w) + 1 for w in buf) + len(word) > max_chars:
            chunks.append(" ".join(buf))
            buf = [word]
        else:
            buf.append(word)
    if buf:
        chunks.append(" ".join(buf))
    return chunks


def ingest_pdf(
    pdf_path: Path,
    out_dir: Path,
    input_origin: str = "REAL_PDF",
    chunk_size: int = 220,
    preferred_order: tuple[str, ...] = ("fitz", "pypdf", "PyPDF2"),
) -> tuple[dict[str, Any], dict[str, Any]]:
    if not pdf_path.is_file():
        raise PDFIngestionError(f"SOURCE_PDF_NOT_FOUND: {pdf_path}")
    raw_bytes = pdf_path.read_bytes()
    if not raw_bytes.startswith(b"%PDF"):
        raise PDFIngestionError(f"INVALID_PDF_HEADER: {pdf_path.name} does not start with %PDF")

    source_sha256 = sha256_bytes(raw_bytes)
    extracted = extract_pdf_with_fallback(pdf_path, preferred_order=preferred_order)

    # OCR-needed detection and strict gating (never pretends OCR ran)
    ocr_pages: list[int] = []
    page_summaries: list[dict[str, Any]] = []
    for p in extracted["pages"]:
        needs_ocr = p["char_count"] < MIN_TEXT_CHARS_PER_PAGE_FOR_NON_OCR
        if needs_ocr:
            ocr_pages.append(p["page_number"])
        page_summaries.append(
            {
                "page_number": p["page_number"],
                "char_count": p["char_count"],
                "image_count": p["image_count"],
                "ocr_needed": needs_ocr,
            }
        )

    ocr_needed = len(ocr_pages) > 0
    full_text = "\n".join(p["text"] for p in extracted["pages"])

    matches = list(SECTION_HEADER_RE.finditer(full_text))
    found_map: dict[str, dict[str, str]] = {}
    ids = [(m[1] or m[2]).upper() for m in matches]
    bounded = len(ids) >= 2 and ids[0] == "I" and ids.count("I") == 1
    for idx, m in enumerate(matches):
        sec_id = ids[idx]
        title = m.group(3).strip()
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(full_text)
        found_map[sec_id] = {"title": title, "body": full_text[start:end].strip()}

    section_audit: dict[str, dict[str, Any]] = {}
    chunks: list[dict[str, Any]] = []

    for sec_id in EXPECTED_SECTIONS:
        # Preserve Sections II-IX refusal explicitly (never fabricate or silently omit)
        if sec_id in REFUSED_POLICY_SECTIONS:
            if sec_id in found_map:
                marker_detected = bool(
                    REFUSAL_RE.search(found_map[sec_id]["title"] + "\n" + found_map[sec_id]["body"])
                )
                section_audit[sec_id] = {
                    "status": "REFUSED",
                    "disclosed": True,
                    "chunk_count": 0,
                    "reason": f"Section {sec_id} refusal preserved per AEQ-009 (marker_detected={marker_detected}). Content not extracted or reconstructed.",
                }
            else:
                section_audit[sec_id] = {
                    "status": "REFUSED",
                    "disclosed": True,
                    "chunk_count": 0,
                    "reason": f"Section {sec_id} absent from PDF stream and preserved as REFUSED per AEQ-009. Content not fabricated or silently omitted.",
                }
            continue

        # Permitted Section I handling
        if ocr_needed and sec_id not in found_map:
            section_audit[sec_id] = {
                "status": "OCR_REQUIRED_NOT_RUN",
                "disclosed": True,
                "chunk_count": 0,
                "reason": f"Section I not extractable from text layer; OCR required on pages {ocr_pages} (ocr_executed=False).",
            }
            continue

        if sec_id not in found_map:
            section_audit[sec_id] = {
                "status": "ABSENT",
                "disclosed": True,
                "chunk_count": 0,
                "reason": "Permitted Section I header not detected in extracted text.",
            }
            continue

        sec_data = found_map[sec_id]
        permitted = sec_data["title"] + "\n" + sec_data["body"]
        if (not bounded or not sec_data["body"] or REFUSAL_RE.search(permitted)
                or AMBIGUOUS_RE.search(permitted) or ocr_needed):
            section_audit[sec_id] = {
                "status": "REFUSED",
                "disclosed": True,
                "chunk_count": 0,
                "reason": "No release. Section I is empty, refused, ambiguous, unbounded or needs OCR.",
            }
            continue

        sec_chunks = chunk_text(sec_data["body"], max_chars=chunk_size)
        for c_idx, text_chunk in enumerate(sec_chunks):
            chunks.append(
                {
                    "chunk_id": f"SEC-{sec_id}-C{c_idx:03d}",
                    "section": sec_id,
                    "title": sec_data["title"],
                    "text": text_chunk,
                    "sha256": sha256_bytes(text_chunk.encode("utf-8")),
                    "status": "VERIFIED_INGESTED",
                }
            )
        section_audit[sec_id] = {
            "status": "INGESTED",
            "disclosed": True,
            "chunk_count": len(sec_chunks),
            "reason": "Permitted Section I extracted, validated, chunked, and SHA-256 hashed.",
        }

    ingested = [s for s in EXPECTED_SECTIONS if section_audit[s]["status"] == "INGESTED"]
    refused = [s for s in EXPECTED_SECTIONS if section_audit[s]["status"] == "REFUSED"]

    if ocr_needed and not ingested:
        overall_status = "OCR_REQUIRED_GATED_WITH_REFUSALS"
    elif not ingested:
        overall_status = "NO_INGEST_WITH_REFUSALS"
    elif refused:
        overall_status = "PARTIAL_INGEST_WITH_REFUSALS"
    else:
        overall_status = "COMPLETE"

    receipt = {
        "schema_version": "1.0",
        "pipeline": "veritas-pdf-ingest",
        "carried_receipts": CARRIED_RECEIPTS,
        "input_origin": input_origin,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "source_file": pdf_path.name,
        "source_bytes": len(raw_bytes),
        "source_sha256": source_sha256,
        "extractor_engine": extracted["engine"],
        "extractor_version": extracted["engine_version"],
        "fallback_chain_attempted": extracted["fallback_chain_attempted"],
        "pdf_metadata": extracted["metadata"],
        "page_count": extracted["page_count"],
        "pages": page_summaries,
        "ocr_gate": {
            "ocr_needed": ocr_needed,
            "ocr_executed": False,
            "ocr_pages": ocr_pages,
            "gate_status": "GATED_OCR_NOT_RUN" if ocr_needed else "NOT_NEEDED",
        },
        "overall_status": overall_status,
        "sections_ingested": ingested,
        "sections_refused": refused,
        "total_chunks": len(chunks),
        "section_audit": section_audit,
    }
    chunks_doc = {
        "schema_version": "1.0",
        "input_origin": input_origin,
        "source_file": pdf_path.name,
        "source_sha256": source_sha256,
        "extractor_engine": extracted["engine"],
        "overall_status": overall_status,
        "sections_ingested": ingested,
        "sections_refused": refused,
        "chunks": chunks,
    }

    data_dir = out_dir / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "chunks.json").write_text(json.dumps(chunks_doc, indent=2, sort_keys=True), encoding="utf-8")
    (data_dir / "ingestion_receipt.json").write_text(json.dumps(receipt, indent=2, sort_keys=True), encoding="utf-8")
    return receipt, chunks_doc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Veritas PDF ingestion (PyMuPDF primary, pypdf/PyPDF2 fallback).")
    parser.add_argument("--pdf", type=Path, required=True, help="Path to source PDF")
    parser.add_argument("--out-dir", type=Path, required=True, help="Output dir (writes data/chunks.json & data/ingestion_receipt.json)")
    parser.add_argument("--origin", default="REAL_PDF", choices=("REAL_PDF", "FIXTURE_PDF"))
    args = parser.parse_args(argv)
    try:
        receipt, _ = ingest_pdf(args.pdf, args.out_dir, input_origin=args.origin)
        print(json.dumps(receipt, indent=2, sort_keys=True))
        return 0
    except Exception as exc:
        print(f"PDF_INGEST_ERROR: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
