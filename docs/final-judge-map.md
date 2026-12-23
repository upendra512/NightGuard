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

## Final-day recovery improvement (separate from overnight shifts)

A real bug in the source-repair workflow re-executed both completed test stages
on resume. The actual child process was killed with SIGKILL after both receipts
were written. The [first live writer](../runs/checkpoint-repair-2026-12-23-first/README.md)
did not modify the source (4 total check stages); the
[second](../runs/checkpoint-repair-2026-12-23-second/README.md) fixed one stage (3).
Both held before reviewer invocation. No ranking of attempts as autonomous success.

The [operator correction](../runs/checkpoint-repair-2026-12-23-operator/README.md)
produces 2 total check stages with memory recall and three controlled model calls
(triage, writer, review). The new end-to-end process test runs during
`npm run judge`. The journal writer also rejects differing replay records
and preserves a single copy of a completed stage. Historical records are intact.
The [final-day main gate check](../runs/final-day-2026-12-23/README.md) is separate
and recorded the stable, already-qualified main revision.

## Counterexample arena — separate from archived live repairs

[Reproduction and interpretation](repair-arena.md). Execute all 50 grammar
variants on eight pinned Python cases each, then compare against the independent
integer-sign oracle. A separate Tirion reviewer must reject both near-miss
controls and approve the candidate, with Omega memory recall. No existing HOLD
is overwritten or treated as publication approval. The [archived local matrix](../runs/repair-arena-2026-12-23-local/README.md) is independently replayed by the suite. The current repair checkpoint also rejects incomplete or wrong-source sample receipts and rechecks actual persisted Omega memory, with a real SIGKILL regression retained.

- [Exact December 23 baseline smoke](../runs/final-main-smoke-2026-12-23/README.md):
  two live observations, first REVIEW for pending CI / stale Sonar, then KEEP
  on the exact officially analyzed SHA. It is not a new overnight shift.
- [Current checkpoint integrity regression](../runs/receipt-integrity-2026-12-23/README.md):
  actual local targeted-test output and a separate real SIGKILL probe, with
  two completed check executions and persisted memory recall.

- [Live counterexample panel](../runs/repair-arena-2026-12-23-live/README.md): Tirion chose the valid candidate, but the separate 7B reviewer returned REVIEW for all three cases. Omega recalled the panel; 2/3 correct, final HOLD, no publication. The raw record is audited against the independent runtime matrix.

## Additional exact-attempt incident response evidence (PR #9 candidate)

[Three real workflow attempts](../runs/incident-triage-2026-12-23/README.md) and independent source reconciliation. Tirion matched one of three selected cases; both false-clear suggestions were held at REVIEW by the exact-source verifier. Omega recalled all receipts. The incomplete agent calibration is a safety demonstration, not an achieved model accuracy target. Open the CI triage tab in the generated dashboard to inspect exact jobs and actions.

### Exact release attestation
[Inspect the real release proof and negative control](../runs/release-proof-2026-12-23/README.md): two stable snapshots plus an independent local match on the previously qualified main, with exact CI steps and official Sonar app identity. Tirion advised REVIEW and Omega recalled the receipt. The deliberately wrong expected SHA yielded HOLD. This is a historical read-only proof, not approval of any subsequent commit.

## Competitive proof sprint

[Fast judge replay](competitive-proof.md) · [Executive morning decision brief](morning-decision-brief.md) · [Sponsor integration provenance](integration-provenance.md). The original shift archives remain untouched.
