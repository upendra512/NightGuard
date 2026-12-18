# NightGuard · Second shift, 18–19 December 2026

**52 successful observations in 52 attempts. All 52 finished as KEEP.** The build agent still advised REVIEW 45 times. Each flag cleared only after the watcher confirmed the exact revision, passing CI, a passing Sonar analysis and the official app check. All four jobs in [run 50315216246](https://github.com/upendra512/NightGuard/actions/runs/50315216246) succeeded on attempt 1. No retry, failed observation or change to the watched code occurred.

[162 raw events](events.jsonl) · [Morning report](morning.md) · [Timing](timing.json) · [Job and ZIP provenance](sources.json) · [File hashes](SHA256SUMS)

## What changed between shifts?

| Measure | [First shift](../2026-12-18/README.md) | Second shift |
| --- | ---: | ---: |
| Continuous coverage | 6h 22m 32.464s | 6h 22m 14.494s |
| Coverage gaps | 0 | 0 |
| Successful observations | 52/52 | 52/52 |
| Matching Sonar passes | 0/45 (missing) | 45/45 |
| Build agent REVIEW recommendations | 45 | 45 |
| Current package scans flagged by release agent | 41/41 | 0/41 |
| Final REVIEW / KEEP | 52 / 0 | 0 / 52 |

The 34 combined observations contribute to both the 45 build checks and 41 dependency scans. The two runs watched different commits. Neither run encountered an actual package update, so this comparison cannot measure how often the agents detect a real update.

## Coverage

The raw window runs from **18 Dec 14:26:41.100 to 20:48:55.731 UTC**, or **18 Dec 19:56:41.100 to 19 Dec 02:18:55.731 IST**. The timing audit uses the earlier of the recorded finish and the start plus monotonic elapsed time for each job. That caps the final window at 20:48:55.594 UTC, 137 ms before the final log entry. The union covers 22,934,494 ms without a break. The largest interval between successful observations within one job, including its boundaries, was 602.416 seconds.

| Watcher | Start UTC, Dec 18 | Finish UTC | Successes / attempts | Raw advice |
| --- | --- | --- | ---: | --- |
| [Builds](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155203420697) | 14:26:42.725 | 16:02:07.038 | 11/11 | REVIEW |
| [Releases](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155203421242) | 14:26:41.100 | 15:22:17.074 | 7/7 | KEEP |
| [Combined](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155239774734) | 15:22:55.714 | 20:48:55.731 | 34/34 | REVIEW / KEEP |

Builds continued through the 38.640 seconds between releases ending and combined starting. Overlap counts once. The [report job](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155449182493) finished at 02:19:21 IST and adds no monitoring time.

## Revision and checks

- Each observation recorded [ebc220627003992d89dbb86e719845c3f341e5fd](https://github.com/upendra512/NightGuard/commit/ebc220627003992d89dbb86e719845c3f341e5fd). All 45 build readings had successful CI, no revision change and Sonar analysis `cd05621c-fc73-48c3-96d6-b1ce316b650c` on that SHA. These are repeated readings of one analysis.
- [Push CI 50269637288](https://github.com/upendra512/NightGuard/actions/runs/50269637288) and [Sonar app check 155048620045](https://github.com/upendra512/NightGuard/runs/155048620045) were matched separately through GitHub against the watched SHA. The journal records CI status and reconciliation, without individual GitHub run IDs.
- All 41 release scans saw Omega core, SDK and memory at 1.5.0 and semver at 7.8.6. Each installed version matched the registry. Zero package warnings, unknown states or lockfile reconciliations. All 34 Node checks returned SKIP. The [crash experiment](../recovery/README.md) was separate.

## Reproduce

The three evidence files in the [morning ZIP](https://github.com/upendra512/NightGuard/actions/runs/50315216246/artifacts/17266467011) were copied unchanged. All four ZIP digests matched GitHub. Each individual journal matched the timestamped JSON events in its job log. Rebuilding the merged files with the original collector reproduced all three byte for byte.

From the repository root, run `npm run evidence`. To rebuild independently, extract the three watcher archives under `input/observations-ci`, `input/observations-packages` and `input/observations-full`. Use a new output directory.

```sh
GITHUB_SHA=ebc220627003992d89dbb86e719845c3f341e5fd node scripts/collect.mjs input rebuilt
for file in events.jsonl morning.md timing.json; do
  cmp "rebuilt/$file" "runs/2026-12-19-50315216246/$file" || exit 1
done
(cd runs/2026-12-19-50315216246 && sha256sum -c SHA256SUMS)
```
