# Hosted incident responder pilot — 23 December 2026

[Original Actions run](https://github.com/upendra512/NightGuard/actions/runs/51287371646) ·
[Exact job log](https://github.com/upendra512/NightGuard/actions/runs/51287371646/job/158429662698) ·
[Raw timestamped events](events.jsonl) · [Source reconciliation](sources.json) · [Initial quality gate failure](quality-failure.json)

The short, read-only live pilot used Tirion CLI v0.5.0.983, pinned Qwen2.5-Coder
1.5B Q4_K_M, Omega SDK and file-memory 1.9.0 on exact commit
`0e552b4faeefec9e59e3e07cf509f6d1eb6d8149`. It ran 08:31:38–08:36:21 UTC
(14:01:38–14:06:21 IST). This is not an overnight shift.

| Actual source attempt | Independent category | Tirion label | Final disposition |
| --- | --- | --- | --- |
| [Agent calibration hold](https://github.com/upendra512/NightGuard/actions/runs/51271248089/attempts/1) | AGENT | NO_FAILURE | REVIEW |
| [Quality gate failure](https://github.com/upendra512/NightGuard/actions/runs/51114363192/attempts/1) | QUALITY | NO_FAILURE | REVIEW |
| [Historical verified PR #8](https://github.com/upendra512/NightGuard/actions/runs/51272873813/attempts/1) | NO_FAILURE | NO_FAILURE | OBSERVED_SUCCESS |

**The pilot failed (exit 2).** Tirion matched 1/3 fixed cases and incorrectly
suggested NO_FAILURE for both genuine failures. All three evidence snapshots
remained stable over inference. Both genuine failures were retained as REVIEW;
the third disposition is a historical observation, not permission to release.
A fresh Omega file-memory instance reported exact recall of all three receipts.
We did not rerun the pilot to obtain a different opinion.

Raw structured events are recovered from timestamped GitHub job-log lines;
the artifact upload succeeded (ID 17642503871, digest in sources.json), but
the ZIP contents were not downloaded. An independent connector retrieval of
each exact GitHub attempt and its jobs reproduced every normalized receipt
field, including exact SHA, job identities, conclusions and failed steps.
Offline audit checks these receipts, hash and deterministic decision/summary.
This is three selected historical cases, not a representative accuracy benchmark,
nor proof of autonomous root-cause diagnosis or repair.

The initial PR #9 CI scan separately failed SonarQube reliability. Its finding,
official check and correction are preserved in quality-failure.json. The prior
overnight, repair, calibration and checkpoint evidence is untouched. No
automatic retry, external repository write or merge occurred.
