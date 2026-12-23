#!/usr/bin/env python3
"""Regression for the exact jq/grep counting stage, without a Bitcoin node."""
import json
import os
from pathlib import Path
import subprocess
import unittest

SCRIPT = Path(__file__).with_name("tx-types.sh")
ENV = {"PATH": "/usr/bin:/bin", "LC_ALL": "C"}
COMMANDS = {
    'grep -c scripthash',
    'grep -cw scripthash',
    'grep -cx scripthash',
    r'grep -cx \"scripthash\"',
}
SUFFIX = r' | tr "\n" " "'
CASES = [
    ([], 0),
    (["scripthash"], 1),
    (["witness_v0_scripthash"], 0),
    (["scripthash", "witness_v0_scripthash"], 1),
    (["scripthash", "witness_v0_scripthash", "pubkeyhash",
      "scripthash", "nulldata", "witness_v0_keyhash"], 2),
    (["nulldata", "pubkey", "witness_v1_taproot"], 0),
    (["unknown-scripthash"], 0),
    (["scripthash-legacy"], 0),
]


class TransactionTypesTests(unittest.TestCase):
    def test_script_syntax(self):
        result = subprocess.run(["/bin/bash", "-n", str(SCRIPT)],
                                env=ENV, timeout=5, capture_output=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_legacy_script_hash_counter(self):
        lines = [line for line in SCRIPT.read_text().splitlines()
                 if "grep " in line and "scripthash" in line
                 and "witness_v0_scripthash" not in line]
        self.assertEqual(len(lines), 1)
        command = lines[0].split("'")[1]
        self.assertIn(command, {item + SUFFIX for item in COMMANDS})
        for values, expected in CASES:
            with self.subTest(values=values):
                data = "".join(json.dumps(value) + "\n" for value in values)
                result = subprocess.run(["/bin/sh", "-c", command], input=data,
                                        text=True, capture_output=True, env=ENV,
                                        timeout=5, check=False)
                self.assertEqual(result.returncode, 0)
                self.assertEqual(result.stderr, "")
                self.assertEqual(result.stdout, str(expected) + " ")


if __name__ == "__main__":
    unittest.main()
