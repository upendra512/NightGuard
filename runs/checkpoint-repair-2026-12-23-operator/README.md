# Operator correction — real process recovery regression

The [first live writer](../checkpoint-repair-2026-12-23-first/README.md) and
[second live writer](../checkpoint-repair-2026-12-23-second/README.md) did not
satisfy the exactly-once completed-check requirement. Neither earned reviewer
approval. Do not count this correction as an autonomous model-generated repair.

The operator selected the fully lazy variant from the bounded grammar and
applied two statements to `src/real-repair.mjs` in the development branch.
Baseline source SHA-256:
`1bbcbe2ccdabb87d00f35f1cf7ce5549f9cdf50a245366d9c733a7f515047824`.
Corrected source SHA-256:
`8caabb97aff99cc86cd429627c460fb2db99d3b1d2acaff222c820e4a35a1860`.

The actual local probe terminated the child with SIGKILL after the baseline
and candidate test receipts were saved, then restarted a fresh process
against that directory. Exit 0; see the literal JSON result in probe.json.
Both checks ran once; three controlled model calls total; new Omega memory
store recalled the saved record. There is no live independent reviewer
approval, no external draft and no additional overnight duration.

Reproduce with `node test/fixtures/checkpoint-probe.mjs` on Linux/macOS with
Node 22.18+, Python 3 at /usr/bin/python3, and installed dependencies.
The regular test suite also invokes the hard-kill proof. The separate
journal append-once change deduplicates replayed stages and rejects conflict.
