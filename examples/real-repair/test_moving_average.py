#!/usr/bin/env python3
"""Regression checks for the real moving-average command (stdlib only)."""
import subprocess
import sys
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("moving-average.py")
DATA = "2 5\n3 9\n4 7\n"


def run(window, field):
    return subprocess.run(
        [sys.executable, "-I", "-B", str(SCRIPT), str(window), str(field)],
        input=DATA, text=True, capture_output=True, timeout=5, check=False,
    )


class MovingAverageTests(unittest.TestCase):
    def test_reject_nonpositive_arguments(self):
        for window, field in [(0, 1), (-1, 1), (2, 0), (2, -1)]:
            with self.subTest(window=window, field=field):
                result = run(window, field)
                self.assertEqual(result.returncode, 1)
                self.assertEqual(result.stdout, "")
                self.assertEqual(
                    result.stderr, "window and field must be positive integers\n"
                )

    def test_valid_outputs_unchanged(self):
        for window, field, expected in [
            (1, 1, "2 5 2.0\n3 9 3.0\n4 7 4.0\n"),
            (2, 1, "2 5\n3 9 2.5\n4 7 3.5\n"),
            (2, 2, "2 5\n3 9 7.0\n4 7 8.0\n"),
            (4, 1, DATA),
        ]:
            with self.subTest(window=window, field=field):
                result = run(window, field)
                self.assertEqual(result.returncode, 0)
                self.assertEqual(result.stdout, expected)
                self.assertEqual(result.stderr, "")


if __name__ == "__main__":
    unittest.main()
