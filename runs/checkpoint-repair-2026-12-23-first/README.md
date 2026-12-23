# Live self-repair pilot 1 — HOLD (no-op writer)

[Run 51267067581](https://github.com/upendra512/NightGuard/actions/runs/51267067581)
job 158362639185, source revision `2606cc394a48e315a48523da575cb653abf4c3a4`.
The actual process test killed the worker after both test receipts were saved.
Four total check executions (two before kill, two duplicate after restart),
three total controlled model calls. This reproduces a real repeated-work bug,
not a newly seeded defect. Both real model weights and servers verified.
Tirion via Omega generated variant 0 (the unchanged eager receipt calls).
The same process probe still counted four checks, so no review was requested,
no candidate was approved or published. Exit 2, RECOVERY_PROBE_FAILED.

The child worker probe uses controlled replies so check counts are reproducible.
The **repair writer** in the surrounding pilot was real Tirion. The
[artifact](https://github.com/upendra512/NightGuard/actions/runs/51267067581/artifacts/17634998219)
digest is `sha256:d8b85e68ebe4873f3b6bf9ecc4034b768c57a601f65ffda001c258ee574a759c`
(metadata only; archive download not verified). Public log events preserved.
Official Sonar and both Node jobs passed for the source revision, 88.3%
new-code coverage, zero new issues/hotspots/duplication. The run added no
overnight duration.
