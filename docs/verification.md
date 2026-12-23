# NightGuard · Morning report

## Second shift · December 18–19

[Run 50315216246](https://github.com/upendra512/NightGuard/actions/runs/50315216246) covered 19:56:41–02:18:55 IST with no observation window gaps. All 52 attempts completed. The build reviewer requested review 45 times. The matching analysis and official Sonar check corroborated passing CI each time. All 41 release checks found current versions without a warning. The 34 combined observations count in both groups. No edit was applied.

[Comparison and provenance](../runs/2026-12-19-50315216246/README.md) · [Raw events](../runs/2026-12-19-50315216246/events.jsonl) · [Report](../runs/2026-12-19-50315216246/morning.md) · [Timing](../runs/2026-12-19-50315216246/timing.json)

Run `npm run evidence` to verify both shifts offline. Use `npm run gate` separately for the current main commit.

## Omega 1.8.1 upgrade · December 20

[Compatibility and coverage](upgrade-2026-12-20.md) · [Pre-upgrade smoke](../runs/smoke-2026-12-20-50604695311/README.md) · [Post-upgrade smoke](../runs/smoke-2026-12-20-50605684409/README.md). Neither short smoke contributes overnight duration. See also [CI-based SonarQube coverage](sonar-coverage-2026-12-20.md).

## First shift

**18 December 2026 · 07:57 IST** | 6 h 22 min 32 s covered | 52 checks completed | 0 changes applied

**Maintainer decision at wake-up — hold approval.** The tests passed, but the watched revision had no Sonar analysis. No dependency needed a version change. The 52 warnings reduce to two investigations.

| What happened overnight | What to inspect |
| --- | --- |
| 45 build checks had no gate | Connect SonarQube and check the analysis against the current main SHA. |
| 41 release checks saw four current packages and still asked for review | Keep the pins. Compare the model’s advice with registry and lockfile evidence. |
| 34 checks saw both problems | Read both signals before deduplicating. The total is 45 + 41 − 34 = 52. |

[Original Actions run](https://github.com/upendra512/NightGuard/actions/runs/50145520929) · [162 raw events](../runs/2026-12-18/events.jsonl) · [Original report](../runs/2026-12-18/morning.md) · [Timing](../runs/2026-12-18/timing.json)

Three jobs overlapped from 01:34:52 through 07:57:24 IST. The union of their windows counts overlap once. Every observation on [48c2434](https://github.com/upendra512/NightGuard/commit/48c2434db6eb873e772ffcafb33ebf11b2d9205d) remains REVIEW. This page is a later reading of that journal. The follow-up checks below contribute zero time to the overnight total.

## After the shift

**Builds.** The first public scan exposed four findings. [The fix](https://github.com/upendra512/NightGuard/commit/2757aab8acbcc1776ee0aca98aebf2fbbebf6ebc) encoded GitHub query parameters, constrained journal reads and used system Git paths for two calls. No rules were suppressed. [Current SonarQube project](https://sonarcloud.io/project/overview?id=upendra512_NightGuard).

**Live validation.** At 09:41 UTC, [the gate check](checks/main.json) matched [CI](https://github.com/upendra512/NightGuard/actions/runs/50268467246) and [Sonar](https://github.com/upendra512/NightGuard/runs/155044688928) to the same revision, `b2af812`. The [subsequent live worker](https://github.com/upendra512/NightGuard/actions/runs/50268467138/job/155044426968) made two full observations. In [both records](checks/live.jsonl), CI advice was REVIEW, release advice was KEEP and the final decision was KEEP. The official Sonar app independently confirmed the passing analysis. Both observations found four current pins and a matching Node version.

**Release replay.** The [local Tirion replay](checks/replay.jsonl) used the first recorded package scan and two synthetic changes. Qwen2.5-Coder 1.5B asked for review in all three cases. The verifier cleared only the recorded scan. Registry data here comes from the journal. The live worker above contacted npm directly.

| Scenario | Model | Final | Why |
| --- | --- | --- | --- |
| Recorded pins | REVIEW | KEEP | All four exact names and versions agree with the registry snapshot and both lockfile records. |
| Simulated patch | REVIEW | REVIEW | A version changed. |
| Simulated missing data | REVIEW | REVIEW | A registry result is unknown. |

**Recovery.** On the [legacy fixture](../examples/legacy), the harness killed the worker group after Omega saved the diagnosis and the repair call started. The [new worker transcript](checks/restart.txt) shows one call after restart, a verified proposal and a clean Git applicability check. The file remained unchanged. Compare the [original recovery trace](../runs/recovery/README.md) and [one-line diff](../runs/recovery/repair.patch). This was a separate controlled failure.

## What Tirion wrote

The original report’s reason column hid 34 release warnings behind CI alerts. In a local Ask session, Tirion 0.5.0.983 drafted a counter for these warnings. The output grammar supplied the function signature. Here is the model’s unedited function body with that signature.

```js
export function releaseStats(rows) {
  let scans = 0;
  let current = 0;
  let flags = 0;
  for (let row of rows) {
    if (row.packages && row.packages.length === 4) {
      scans++;
      if (row.packages.every(change => change === "current")) {
        current++;
        if (row.packages[3].split("/").pop() === "REVIEW") {
          flags++;
        }
      }
    }
  }
  return { scans, current, flags };
}
```

The [reviewed code](../src/reviews.mjs) reads each package’s `change` property, then takes the release label from the end of `row.advice`. The [regression tests](../test/summary.test.mjs) verify the counts on the archived journal and both newer live observations.

## Reproduce the comparisons

After `npm ci --ignore-scripts`, run these from the repository root. The last command reads GitHub and SonarQube Cloud. Its result follows current main.

```sh
npm test
npm run evidence
node scripts/brief.mjs runs/2026-12-18/events.jsonl
node scripts/brief.mjs - < docs/checks/live.jsonl
npm run gate
```

With [local Tirion configured](../README.md#run-with-a-local-model), run `node scripts/recheck-releases.mjs` and, on Linux, `node scripts/recovery.mjs`. Local model responses can vary. The [hash manifest](evidence.sha256) covers all eight original files under `runs/`. Compare them with the [handoff revision](https://github.com/upendra512/NightGuard/tree/dd990c820cfc38a97720fd60ee426040658dece0/runs) for independent verification.

## Verified repair workflow

The [offline dashboard and verification guide](studio/README.md) compare both complete archived shifts. The earlier partial sample is retained separately with its original handover advice. The [four writer traces](studio/README.md#four-actual-local-attempts) include both failures. The local fixture results and controlled candidate tests do not establish a live candidate SonarQube pass.

## Real public-fork repair

The [first source-repair pilot](../runs/real-repair-2026-12-22/README.md) is archived with the raw reviewer dissent and initial security gate failure. The source was fetched from a public authorized fork and pinned by hash. Four bad-argument checks failed before the model-written candidate; 8/8 passed after. The run exited HOLD and did not publish a target PR.

## Read-only CI incident response

[Three actual attempt receipts](../runs/incident-triage-2026-12-23/README.md) independently match GitHub attempt/job metadata. Tirion returned false-clear labels on both failed attempts; the deterministic audit retained REVIEW and the workflow exited 2. The success receipt is not a release gate. The initial separate SonarQube reliability failure is preserved. Run `npm run evidence` and open the CI triage dashboard tab.

## Competitive proof sprint

[Fast judge replay](competitive-proof.md) · [Executive morning decision brief](morning-decision-brief.md) · [Sponsor integration provenance](integration-provenance.md). The original shift archives remain untouched.
