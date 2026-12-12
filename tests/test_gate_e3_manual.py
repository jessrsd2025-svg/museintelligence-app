from __future__ import annotations

from pathlib import Path
import tempfile
import unittest

from tools.aequitas_gate_linter import MANUAL, gate_e3


class TestGateE3RemainsManual(unittest.TestCase):
    def test_signature_shaped_record_does_not_auto_pass_human_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "review.md"
            path.write_text(
                "human_reviewer: Jesse Marshall; approved_at: 2026-12-12\n",
                encoding="utf-8",
            )
            result = gate_e3(root, [path])
        self.assertEqual(result.status, MANUAL)
        self.assertIn("authenticate", result.note)

    def test_missing_review_record_also_remains_manual(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            result = gate_e3(root, [])
        self.assertEqual(result.status, MANUAL)


if __name__ == "__main__":
    unittest.main()
