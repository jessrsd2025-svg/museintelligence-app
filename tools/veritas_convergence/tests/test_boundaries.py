import json
import tempfile
import unittest
from pathlib import Path

from reportlab.pdfgen import canvas
from src.pdf_ingest import ingest_pdf


class SectionBoundaryTests(unittest.TestCase):
    def check_pdf(self, heading, engine="fitz", expected=True, extra=()):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pdf = root / "fixture.pdf"
            c = canvas.Canvas(str(pdf), invariant=1)
            lines = ["SECTION I. Overview", "Permitted text for Section I.", heading,
                     "SYNTHETIC_SENTINEL", *extra]
            for i, line in enumerate(lines):
                c.drawString(50, 750 - 20*i, line)
            c.save()
            receipt, doc = ingest_pdf(pdf, root, "FIXTURE_PDF", preferred_order=(engine,))
            self.assertEqual(receipt["sections_ingested"], ["I"] if expected else [])
            self.assertTrue(set("II III IV V VI VII VIII IX".split()) <= set(receipt["sections_refused"]))
            self.assertEqual([v["text"] for v in doc["chunks"]],
                             ["Permitted text for Section I."] if expected else [])
            for path in (root / "data").glob("*.json"):
                self.assertNotIn("SYNTHETIC_SENTINEL", path.read_text())
            self.assertEqual(doc, json.loads((root / "data/chunks.json").read_text()))

    def test_original_failure(self):
        self.check_pdf("II. Refused")

    def test_fallback(self):
        self.check_pdf("II. Refused", engine="pypdf")

    def test_bare_roman_boundaries(self):
        for numeral in "II III IV V VI VII VIII IX".split():
            with self.subTest(numeral=numeral):
                self.check_pdf(numeral + ") Details")

    def test_lowercase_and_indentation(self):
        self.check_pdf("    section ii: Details")

    def test_duplicate_section_i(self):
        self.check_pdf("SECTION II. Details", expected=False,
                       extra=("SECTION I. Reopened", "SYNTHETIC_SENTINEL"))

    def test_no_closing_boundary(self):
        self.check_pdf("Unknown heading", expected=False)

    def test_malformed_before_valid_boundary(self):
        self.check_pdf("Section 2. Refused", expected=False, extra=("SECTION III. Details",))

    def test_refused_body_before_valid_boundary(self):
        self.check_pdf("ACCESS REFUSED", expected=False, extra=("SECTION III. Details",))

    def test_numbered_before_valid_boundary(self):
        self.check_pdf("2 Details", expected=False, extra=("SECTION III. Details",))
