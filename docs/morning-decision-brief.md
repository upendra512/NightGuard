# Morning decision brief · NightGuard

**Scope:** the two completed unattended shifts, plus later clearly separated
qualification and repair pilots. Read-only monitoring of NightGuard's own
public repository; no automatic merge, production deployment or new overnight run.

## The decision at wake-up

| Window (IST) | Continuous coverage | Completed | Decision |
|---|---:|---:|---|
| Dec 18 01:34:52–07:57:24 | 6h 22m 32.464s | 52/52 | REVIEW: no matching Sonar scan |
| Dec 18 19:56:41–Dec 19 02:18:55 | 6h 22m 14.494s | 52/52 | KEEP: exact CI and analysis available |

Both windows have **zero gaps**. Overlap within each counts once. The 104
observations are not 104 issue closures. No package update was observed.
The watched revisions differ; the comparison is an operational progression,
not a controlled accuracy experiment.

## Prioritized maintainer actions

| Priority / owner | Action | Evidence and status |
|---|---|---|
| P0 · release owner | Keep release approval tied to one exact SHA, CI attempt and official Sonar result. Do not reuse a historical green check. | [Strict proof](release-proof.md), [wrong-SHA negative control](../runs/release-proof-2026-12-23/README.md). |
| P1 · CI owner | Inspect two actual failed workflow attempts; do not accept model false clears or rerun to obtain a nicer label. | [CI triage journal](../runs/incident-triage-2026-12-23/README.md); both held REVIEW. |
| P1 · repair owner | Require unique Sonar context fields and complete controlled regressions before considering the isolated candidate. | [Source defect and replay](competitive-proof.md). Do not waive independent review. |
| P2 · dependency owner | Keep the four archived current pins; re-read registry + lockfile on a fresh shift before recommending upgrades. | [Shift 2 package observations](../runs/2026-12-19-50315216246/README.md); zero warnings across 41 scans. |
| P2 · maintainer | Retain the five third-party fork HOLDs. Consider human review only with exact candidate tests and external CI/Sonar evidence. | [Public-fork repair evidence](real-repository-repair.md); no target PR. |

## Evidence that makes the decision trustworthy

- 45 build warnings on shift 2 were reconciled with the same analyzed revision
  and passing CI/Sonar, not deleted. 34 combined observations contribute to the
  build and dependency subsets; they are not extra observations.
- [First raw journal](../runs/2026-12-18/events.jsonl) ·
  [Second raw journal](../runs/2026-12-19-50315216246/events.jsonl) ·
  [GitHub actions 1](https://github.com/upendra512/NightGuard/actions/runs/50145520929) ·
  [GitHub actions 2](https://github.com/upendra512/NightGuard/actions/runs/50315216246).
- A real SIGKILL recovered persisted Omega work. Later controlled regression
  demonstrates two completed checks before interruption and two total after
  restart. [Recovery receipts](../runs/recovery/README.md) ·
  [New process probe](../runs/receipt-integrity-2026-12-23/probe.json).
- [Live reviewer panel](../runs/repair-arena-2026-12-23-live/README.md) matched
  2/3 controls, remained HOLD. [Live incident triage](../runs/incident-triage-2026-12-23/README.md)
  matched 1/3; deterministic review prevented two false clears.
- [Qualified baseline](https://github.com/upendra512/NightGuard/commit/77c1395a04ca02df78d1f3e1a667f24f5af1594b)
  had [passing exact CI](https://github.com/upendra512/NightGuard/actions/runs/51349660553)
  and [official Sonar](https://github.com/upendra512/NightGuard/runs/158643777860).
  Treat subsequent isolated branch results separately. Recheck before merging.

No speculative time or money savings, live incident remediation, or deployment
claims are inferred from these observations. This decision brief supplements,
rather than edits, the original overnight reports.

## Isolated repair-publication follow-up

A separate short sprint investigates safe restart after a branch, commit ref,
or draft has already been published. See [recovery method and limitations](draft-publication-recovery.md)
and the [first failed model attempt](../runs/draft-publication-2026-12-23-first/README.md).
The original two overnight reports and all previous refusals remain unchanged.
The new tests use actual process termination and a persistent simulated remote;
they do not count as extra unattended time or external repair PRs.

**Latest repair decision:** keep the existing main. Both live writer attempts
held at deterministic recovery verification; neither invoked the reviewer.
The operator correction independently passed all three interruption boundaries.
Review the [isolated repair decision](draft-publication-recovery.md) before
considering a merge. This is one actual source defect, not three issue closures.
No external fork publication from either model attempt.
