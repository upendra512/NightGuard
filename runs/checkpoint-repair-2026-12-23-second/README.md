# Live self-repair pilot 2 — HOLD (partial fix)

[Run 51267710895](https://github.com/upendra512/NightGuard/actions/runs/51267710895),
job 158364758777, revision `da991c94f87e06ea25d28a8d3bf900fd6312a6ea`.
Actual failed-test feedback from pilot 1 was included in the writer prompt.
This time real Tirion generated variant 1 (defer candidate check, still
eagerly run baseline check). The independent actual SIGKILL probe measured
3 total test-stage executions, improved from 4, but the requirement is 2.
The deterministic acceptance check rejected the partial fix, no independent
review was requested, no autonomous candidate was published. Exit 2.

Both model servers were ready and pinned hashes verified. The child process
uses controlled model replies, not live inference. Artifact
[17634184424](https://github.com/upendra512/NightGuard/actions/runs/51267710895/artifacts/17634184424),
digest `sha256:55a71bcb909fb909efaa53c0516b56ff134e8b5c1e04bbf509be5baf55b23644` (metadata only, not downloaded).
Raw timestamped public events retained; exact product revision passed both
Node jobs and official Sonar (88.4% new-code coverage, 0 new issues/hotspots/
duplication). Short pilot, not additional overnight time.

Two failed writer attempts remain retained; the subsequent correction is
operator-authored from the proven variant, not claimed as autonomous.
