# Veritas PDF ingestion candidate

Local sandbox module for MuseIntelligence at 3f27fb6d70b36f6fbc2b1e0e13138367d4024d88 on feat/aequitas-072-b6a8. This directory is self-contained. It changes no application entry points. The original six tests are unchanged. The optional GitHub checkout helper was unused and the deployment implementation is excluded. The static manifest retains the original transport identifier for compatibility.

Run from tools/veritas_convergence with Python 3.12 and the dependencies in requirements.txt. Use a fresh output directory for each run. A fatal PDF error does not clear older output.

```sh
python -B -m unittest discover -s tests -v
python -B -m src.generate_fixtures --out-dir fixtures
python -B -m src.pdf_ingest --pdf fixtures/sample_veritas_partial.pdf --out-dir site --origin FIXTURE_PDF
python -B -m src.build_site --site-dir site
```

Only an explicit SECTION I opens ingestion. A recognized Roman II through IX heading closes it. Duplicate openings, missing closing headings, OCR flags and detected ambiguous boundaries withhold Section I. This conservative choice also withholds standalone Section I documents. Sections II through IX remain refused. Text extraction depends on reading order and recognizable headings. The parser cannot guarantee detection of missing or arbitrarily formatted headings. Test fixtures do not establish acceptance for real documents. VERIFIED_INGESTED denotes extraction, not human verification of facts.
