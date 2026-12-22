# Third live source-repair pilot — HOLD

[Run 51116553463](https://github.com/upendra512/NightGuard/actions/runs/51116553463),
NightGuard revision `46f631822a1308f16613231739dbcedd5e5291bd`.
Stage events extracted from completed job 157850661790 with original timestamps.
The writer selected code 10, all 8 checks passed, reviewer code 1 was REVIEW.
The exact candidate and observed exit codes were provided to the reviewer.
The workflow still refused to publish; no approval or successful durable memory
was claimed. This is not an execution failure of the candidate.
Artifact [17571242626](https://github.com/upendra512/NightGuard/actions/runs/51116553463/artifacts/17571242626),
reported SHA-256 `fb32bc04d988b7f711c443493b4394ed31fd95326017aa529c7f0615faebcebb`;
artifact bytes were not downloaded. The independent 1.5B reviewer persisted
in dissent across three attempts. An independently configured larger model is
the next remediation, retaining the gate.

[Exact revision CI and Sonar](https://github.com/upendra512/NightGuard/actions/runs/51116565555):
both Node versions passed, Sonar PASS, zero new and accepted issues, zero
security hotspots, 87.8% new-code coverage and 0.0% duplication. No quality
gate relaxation or dismissed issues.
