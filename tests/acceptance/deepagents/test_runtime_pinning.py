# test_runtime_pinning.py — Dependency pinning assertions DEP-001–DEP-007.
#
# Baseline: Deep Agents 0.7.42 (released 2026-11-26). PC-003 / DEP-001–
# DEP-007 are RESOLVED by the 0.7.42 baseline update (2026-11-28, approved
# by Jesse Marshall). These tests assert the RESOLVED state — baseline,
# minimum and pin agree — and that the pin is still only a CANDIDATE (never
# applied/installed). They do NOT flag an open mismatch: the mismatch is
# resolved. The 0.7.41 inspection is historical.
#
# Source: ~/workspace/notes/deepagents-0.7.42-reconciliation.md (VERIFIED_FACT
# against live GitHub CHANGELOG/releases, 2026-11-28); agents/registry.yaml
# harness block; governance/policy_conflict_register.md PC-003 (RESOLVED).

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import conftest


def version_tuple(version):
    return tuple(int(p) for p in version.split("."))


class TestDepResolvedState(unittest.TestCase):
    def setUp(self):
        self.harness = conftest.load_registry()["harness"]

    def test_dep001_baseline_is_0742(self):
        """DEP-001: baseline is Deep Agents 0.7.42 (released 2026-11-26)."""
        self.assertEqual(self.harness["baseline_version"],
                         conftest.BASELINE_VERSION)
        self.assertEqual(self.harness["baseline_released"],
                         conftest.BASELINE_RELEASED)
        self.assertIn("0.7.42 is the current release",
                      self.harness["baseline_note"])

    def test_dep002_minimum_is_gte_0742(self):
        """DEP-002: minimum version is deepagents >=0.7.42."""
        self.assertEqual(self.harness["minimum_version"],
                         conftest.MINIMUM_VERSION)
        self.assertTrue(self.harness["minimum_version"].startswith(">="))

    def test_dep003_baseline_and_minimum_agree(self):
        """DEP-003: baseline 0.7.42 satisfies the >=0.7.42 minimum.

        The old conflict (0.7.41 inspection vs >=0.7.42 minimum) is
        resolved: baseline and minimum now agree.
        """
        baseline = version_tuple(self.harness["baseline_version"])
        minimum = version_tuple(self.harness["minimum_version"][2:])
        self.assertGreaterEqual(baseline, minimum)

    def test_dep004_pin_is_0742_release_commit(self):
        """DEP-004: pin candidate is bbda2294…, the 0.7.42 release commit."""
        self.assertEqual(self.harness["pin_candidate"], conftest.PIN_CANDIDATE)
        self.assertTrue(conftest.is_40_hex(self.harness["pin_candidate"]))
        self.assertIn(conftest.PIN_CANDIDATE_DATE, self.harness["pin_note"])
        self.assertIn(conftest.PIN_CANDIDATE_MESSAGE, self.harness["pin_note"])

    def test_dep005_old_pin_superseded_not_the_release_commit(self):
        """DEP-005: old pin 87f6080d… is superseded; it is NOT the pin."""
        self.assertEqual(self.harness["superseded_pin"], conftest.SUPERSEDED_PIN)
        self.assertNotEqual(self.harness["pin_candidate"],
                            self.harness["superseded_pin"])
        self.assertIn("NOT the 0.7.42 release commit",
                      self.harness["superseded_pin_note"])
        self.assertIn(conftest.SUPERSEDED_PIN_MESSAGE,
                      self.harness["superseded_pin_note"])
        # The old pin must not appear as the pin anywhere in the registry.
        registry_text = str(conftest.load_registry())
        self.assertNotIn(f"'pin_candidate': '{conftest.SUPERSEDED_PIN}'",
                         registry_text)

    def test_dep006_pin_is_candidate_reverify_via_tool_gh_01(self):
        """DEP-006: pin status CANDIDATE; re-verify via TOOL-GH-01 at A3.

        NEVER assert the pin as applied/installed.
        """
        self.assertEqual(self.harness["pin_status"], "CANDIDATE")
        self.assertIn("CANDIDATE", self.harness["pin_note"])
        self.assertIn("re-verified via TOOL-GH-01", self.harness["pin_note"])
        self.assertIn("Gate A3", self.harness["pin_note"])
        self.assertIn("Do NOT present it as an applied pin",
                      self.harness["pin_note"])
        self.assertNotIn("APPLIED", self.harness["pin_status"])
        self.assertNotIn("INSTALLED", self.harness["pin_status"])

    def test_dep007_qwen_pin_unchanged_still_unapplied(self):
        """DEP-007: Qwen pin a09a35458c… UNCHANGED and still UNAPPLIED."""
        model = conftest.load_registry()["model"]
        self.assertEqual(model["pin_candidate"], conftest.QWEN_PIN_CANDIDATE)
        self.assertTrue(conftest.is_40_hex(model["pin_candidate"]))
        self.assertEqual(model["pin_status"], "UNAPPLIED")
        self.assertIn("PC-007", model["pin_note"])

    def test_pc003_resolved_in_register(self):
        text = conftest.REGISTER_PATH.read_text(encoding="utf-8")
        self.assertIn("RESOLVED by the 0.7.42 baseline update", text)
        self.assertIn(conftest.PIN_CANDIDATE, text)

    def test_release_still_blocked_until_pins_verified(self):
        # Resolution of PC-003 does not authorise install: the candidate
        # pin still needs TOOL-GH-01 re-verification, and the Qwen pin is
        # still unapplied, so release remains blocked.
        reasons = conftest.release_blocked_reasons(conftest.load_registry())
        self.assertTrue(any("CANDIDATE" in r for r in reasons))
        self.assertTrue(any("Qwen" in r for r in reasons))


class TestPinFormat(unittest.TestCase):
    def test_both_pins_are_40_hex(self):
        self.assertTrue(conftest.is_40_hex(conftest.PIN_CANDIDATE))
        self.assertTrue(conftest.is_40_hex(conftest.SUPERSEDED_PIN))
        self.assertTrue(conftest.is_40_hex(conftest.QWEN_PIN_CANDIDATE))

    def test_live_head_is_past_0742(self):
        # Live HEAD 575b6d92 (2026-11-28) is past 0.7.42; the pin is the
        # release commit, not HEAD — pinning to HEAD would be a floating ref.
        harness = conftest.load_registry()["harness"]
        self.assertNotIn(conftest.LIVE_HEAD_SHORT, harness["pin_candidate"])
        self.assertIn(conftest.LIVE_HEAD_SHORT,
                      harness["minimum_version_note"])


if __name__ == "__main__":
    unittest.main()
