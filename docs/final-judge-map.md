# Judge evidence map · 23 December 2026

**Decision first.** NightGuard is a maintainer's overnight CI and dependency
watcher with a bounded repair crew. It never auto-merges. The following
experiments are deliberately separate; do not add short-pilot duration to the
two unattended shifts or treat a passing fixture as an upstream repair.

| Claim | Primary evidence |
|---|---|
| Two uninterrupted unattended windows, each above six hours | [First](../runs/2026-12-18/README.md) · [Second](../runs/2026-12-19-50315216246/README.md) · `npm run evidence` |
| Raw conservative advice retained; 45 build decisions reconciled on the same analyzed revision in shift 2 | [Second morning report](../runs/2026-12-19-50315216246/morning.md) · [raw events](../runs/2026-12-19-50315216246/events.jsonl) |
| Tirion contributions, actual code and corrections | [Development record](verification.md#what-tirion-wrote) |
| Omega resume after stopping a real worker mid-job | [Pull-the-plug recording](../runs/recovery/README.md) · [writer drill](studio/README.md) |
| Controlled broken Node pin: real fail-before, live Tirion proposal, exact candidate CI/Sonar pass | [Draft PR #4](https://github.com/upendra512/NightGuard/pull/4) · [receipts](../runs/repair-2026-12-21/README.md). Operator materialized the candidate; not an autonomous PR. |
| A real third-party fork's four invalid argument regressions failed before, passed after; independent reviewer held them | [Five live attempts](real-repository-repair.md) · [latest actual refusal](../runs/real-repair-2026-12-23-fifth/README.md). No external PR or merge. |
| Official quality gate, real GitHub tests, independent audit | [SonarQube Cloud](https://sonarcloud.io/project/overview?id=upendra512_NightGuard) · [GitHub Actions](https://github.com/upendra512/NightGuard/actions) · `npm run gate` |
| Offline reproduction | `npm ci --ignore-scripts && npm run judge` (Node 22.18+, Git, Python 3) |

## Judge in two minutes, then reproduce

1. Open the second morning report, inspect one reconciled build and one
   package observation. Follow the original action and exact analyzed SHA.
2. Review the isolated candidate PR and its recorded CI/Sonar identity.
3. Inspect the live recovery trace; completed stages are not model calls again.
4. Generate the offline interactive dashboard with
   `npm run --silent dashboard > /tmp/NightGuard_Morning.html`.
   Open Incidents and Repair queue. All rejected attempts remain visible.
5. To audit local checks without any model credential, run the judge command.
   Its benchmark uses controlled responses, so it proves mechanics and policy,
   not inference accuracy. `npm run gate` is an online current-main check.

## High-integrity scope

The two shifts are read-only observations of NightGuard's own public repo,
not six hours of patching another repo. The actual target fork's 8/8 tests do
not overrule independent reviewer dissent. The earlier isolated pin candidate
was applied by an operator and never merged. Missing external Sonar, stale
revisions and provider outages are HOLD conditions. The real security
and coverage findings in NightGuard itself were fixed without removing rules;
[the first repair pilot's failure](../runs/real-repair-2026-12-22/sonar-first.json)
is retained with the raw history. Other development tooling is disclosed in
the README; do not claim every product edit was authored by Tirion.
