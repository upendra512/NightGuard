# Pinned real transaction-type counter
From the authorized public Bitcoin Optech fork:
https://github.com/upendra512/bitcoinops.github.io/blob/7608647caa25675c56859439098c1f1eb9095e37/_contrib/stats/tx-types.sh
Source copied unchanged; see the original repository license. The synthetic
JSON-line fixtures represent jq string output and additional near misses.
The full blockchain collection is not executed. The regression reproduces
overlap in the actual legacy grep command and validates only that narrowed stage.

The exact original source bytes are stored at
`test/fixtures/tx-type-original.sh.txt` as a non-executable reference fixture.
The pinned blob and SHA-256 remain identical to the source. To run the
standalone Python regression on the unmodified source, copy those bytes to
`tx-types.sh` in a temporary directory with `test_tx_types.py`. For a real
fork repair the test sits beside the actual script. The source snapshot is
not maintained NightGuard application code.
