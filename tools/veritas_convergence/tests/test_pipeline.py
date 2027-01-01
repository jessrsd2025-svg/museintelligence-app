#!/usr/bin/env python3
"""Unit and integration tests for Veritas PDF ingestion, OCR gating, landing build, and ZIP/API safety."""
from __future__ import annotations

import json
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

from src.build_site import SITE_ASSETS, build_site
from src.generate_fixtures import create_ocr_needed_pdf, create_partial_refusal_pdf
from src.github_zip_api import checkout_zipball, deploy_site_dir, safe_extract_zip
from src.pdf_ingest import PDFIngestionError, ingest_pdf


class VeritasPipelineTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.work = Path(self.tmp.name)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_01_partial_pdf_ingest_and_section_refusal_preservation(self) -> None:
        pdf_path = create_partial_refusal_pdf(self.work / "partial.pdf")
        out_dir = self.work / "site_out"
        receipt, chunks_doc = ingest_pdf(pdf_path, out_dir, input_origin="FIXTURE_PDF")

        self.assertEqual(receipt["overall_status"], "PARTIAL_INGEST_WITH_REFUSALS")
        self.assertEqual(receipt["sections_ingested"], ["I"])
        self.assertEqual(receipt["sections_refused"], ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX"])
        self.assertFalse(receipt["ocr_gate"]["ocr_needed"])
        self.assertFalse(receipt["ocr_gate"]["ocr_executed"])
        self.assertGreaterEqual(receipt["total_chunks"], 1)
        self.assertTrue(all(c["section"] == "I" for c in chunks_doc["chunks"]))
        # Confirm fallback chain recorded PyMuPDF primary attempt -> fallback engine
        engines_tried = [e["engine"] for e in receipt["fallback_chain_attempted"]]
        self.assertEqual(engines_tried[0], "fitz")
        self.assertEqual(receipt["fallback_chain_attempted"][-1]["outcome"], "SUCCESS")

    def test_02_pymupdf_primary_path_via_mock_adapter(self) -> None:
        pdf_path = create_partial_refusal_pdf(self.work / "primary_mock.pdf")
        fake_extract = {
            "engine": "PyMuPDF",
            "engine_version": "1.24.0-mock",
            "metadata": {"title": "Mock Primary"},
            "page_count": 1,
            "pages": [
                {
                    "page_number": 1,
                    "char_count": 120,
                    "image_count": 0,
                    "text": "SECTION I. OVERVIEW\nValid primary extractor text for verification.\nSECTION II. REFUSED [ACCESS REFUSED]",
                }
            ],
            "fallback_chain_attempted": [{"engine": "fitz", "outcome": "SUCCESS"}],
        }
        with mock.patch("src.pdf_ingest._extract_with_pymupdf", return_value=fake_extract):
            receipt, _ = ingest_pdf(pdf_path, self.work / "mock_out", input_origin="FIXTURE_PDF")
        self.assertEqual(receipt["extractor_engine"], "PyMuPDF")
        self.assertEqual(receipt["sections_ingested"], ["I"])
        self.assertEqual(receipt["sections_refused"], ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX"])

    def test_03_ocr_needed_detection_and_gating_without_pretending_success(self) -> None:
        ocr_pdf = create_ocr_needed_pdf(self.work / "ocr_needed.pdf")
        receipt, chunks_doc = ingest_pdf(ocr_pdf, self.work / "ocr_out", input_origin="FIXTURE_PDF")

        self.assertTrue(receipt["ocr_gate"]["ocr_needed"])
        self.assertFalse(receipt["ocr_gate"]["ocr_executed"])
        self.assertEqual(receipt["ocr_gate"]["gate_status"], "GATED_OCR_NOT_RUN")
        self.assertEqual(receipt["ocr_gate"]["ocr_pages"], [1])
        self.assertEqual(receipt["overall_status"], "OCR_REQUIRED_GATED_WITH_REFUSALS")
        self.assertEqual(receipt["section_audit"]["I"]["status"], "OCR_REQUIRED_NOT_RUN")
        self.assertEqual(receipt["sections_refused"], ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX"])
        self.assertEqual(chunks_doc["chunks"], [])

    def test_04_error_handling_missing_and_corrupt_pdf(self) -> None:
        with self.assertRaises(PDFIngestionError):
            ingest_pdf(self.work / "does_not_exist.pdf", self.work / "err1")

        bad_pdf = self.work / "not_a_pdf.pdf"
        bad_pdf.write_bytes(b"NOT_A_PDF_STREAM")
        with self.assertRaises(PDFIngestionError):
            ingest_pdf(bad_pdf, self.work / "err2")

    def test_05_landing_site_build_and_static_data_consumption(self) -> None:
        pdf_path = create_partial_refusal_pdf(self.work / "landing.pdf")
        site_dir = self.work / "gh_pages_site"
        ingest_pdf(pdf_path, site_dir, input_origin="FIXTURE_PDF")
        manifest = build_site(site_dir)

        self.assertTrue(manifest["static_only_no_secrets"])
        self.assertEqual(manifest["deployment_transport"], "ZIP_API_NO_SSL_CHECKOUT")
        self.assertEqual(manifest["sections_refused"], ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX"])
        for rel in SITE_ASSETS:
            self.assertTrue((site_dir / rel).is_file(), f"Missing static asset: {rel}")
            self.assertIn(rel, manifest["assets_sha256"])
        app_js = (site_dir / "app.js").read_text(encoding="utf-8")
        index_html = (site_dir / "index.html").read_text(encoding="utf-8")
        self.assertIn("./manifest.json", app_js)
        self.assertIn("./data/ingestion_receipt.json", app_js)
        self.assertIn("./data/chunks.json", app_js)
        self.assertIn("section-audit-body", index_html)
        self.assertNotIn("GITHUB_TOKEN", app_js)

    def test_06_zip_api_safe_extract_rejects_traversal_and_fail_closed_env(self) -> None:
        evil_zip = self.work / "evil.zip"
        with zipfile.ZipFile(evil_zip, "w") as zf:
            zf.writestr("repo/../../outside.txt", "escape")
        with self.assertRaises(ValueError):
            safe_extract_zip(evil_zip, self.work / "out_evil")

        saved = {k: os.environ.pop(k, None) for k in ("GITHUB_OWNER", "GITHUB_REPO", "GITHUB_BRANCH", "GITHUB_PAGES_BRANCH", "GITHUB_TOKEN")}
        try:
            with self.assertRaises(RuntimeError):
                checkout_zipball(self.work / "co_fail")
            with self.assertRaises(RuntimeError):
                deploy_site_dir(self.work, confirm_push=True)
        finally:
            for k, v in saved.items():
                if v is not None:
                    os.environ[k] = v


if __name__ == "__main__":
    unittest.main(verbosity=2)
