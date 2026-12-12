from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from tools.aequitas_gate_linter import FAIL, PASS, gate_b4


class TestGateB4SummaryIsolation(unittest.TestCase):
    def _run(self, content: str):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "sample.md"
            path.write_text(content, encoding="utf-8")
            return gate_b4(root, [path])

    def test_normative_policy_statement_is_not_a_generated_summary_payload(self):
        result = self._run(
            "Research agent rule: generated summary is not source evidence.\n"
        )
        self.assertEqual(result.status, PASS, result.findings)

    def test_unlabelled_generated_summary_payload_fails(self):
        result = self._run("ChatGPT summary: the source says X.\n")
        self.assertEqual(result.status, FAIL)
        self.assertEqual(len(result.findings), 1)

    def test_labelled_generated_summary_payload_passes(self):
        result = self._run(
            "ChatGPT summary (GENERATED_ANALYSIS): the source says X.\n"
        )
        self.assertEqual(result.status, PASS, result.findings)


if __name__ == "__main__":
    unittest.main()
