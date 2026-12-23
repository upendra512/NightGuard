# Judge quickstart

NightGuard can propose a constrained Node runtime pin repair and requires evidence
before recommending human approval. It never rewrites or automatically merges
the target repository.

## Reproduce without models (Node 22.18+, Git and Python 3)

```sh
npm ci --ignore-scripts
npm run judge  # tests, evidence audit, controlled benchmark
npm run --silent dashboard > /tmp/NightGuard_Morning.html
npm run gate
```

Open the generated HTML locally. The inbox distinguishes genuine recent
dependency alerts from the completed unattended overnight shifts. The original
journals remain downloadable through the dashboard.

## Investigate incidents

Open the Incidents tab, filter by reason or full SHA, and expand the original observed records. For an explicit public repository portfolio, use `npm run portfolio -- examples/portfolio.json` with the local model. Missing Sonar evidence must stay REVIEW. See [the guide](competitive-sprint.md) for configuration and the separate pin-format rehearsal.

## Actual local model and recovery

Follow the [Tirion setup](../README.md#run-with-a-local-model). Run
`npm run repair -- ./examples/legacy` to generate a local draft; exit 2 is
expected until a matching candidate has verified CI and SonarQube. The
[recovery walkthrough](studio/README.md) documents live worker termination,
attempts that failed, and the resumed writer. `npm run drill` with Tirion
and the numeric writer profile repeats the worker-kill drill on Linux.

## How the tools cooperate

```mermaid
flowchart LR
 A[Inspect manifest and pin] --> B[Omega diagnosis]
 B --> C[Tirion numeric writer]
 C --> D[Independent bounded diff verifier]
 D --> E[Candidate branch CI]
 E --> F[SonarQube exact commit evidence]
 F --> G[Omega CI reviewer]
 G --> H[Human review; no auto-merge]
```

- [Tirion build contributions and corrections](verification.md#what-tirion-wrote).
- [Omega overnight run one](../runs/2026-12-18/README.md) and
  [run two](../runs/2026-12-19-50315216246/README.md). Compare raw and final
  decisions; overlapping jobs are counted once.
- [Checkpoint evidence](../runs/recovery/README.md), [local writer drill](studio/README.md).
- [SonarQube integration and real smoke](sonar-coverage-2026-12-20.md).
- [Controlled fault benchmark](../runs/benchmark-2026-12-21/README.md).
- [Live isolated repair evidence](../runs/repair-2026-12-21/README.md).
- [Quality dashboard](https://sonarcloud.io/project/overview?id=upendra512_NightGuard).

## Limitations and troubleshooting

Node pin repairs are restricted to a single exact pin in a trusted checkout: either a version mismatch or a CRLF/missing-LF format problem. The latter is a local draft only and does not claim remote candidate readiness.
No arbitrary package scripts or third-party fixes are executed by the writer.
A missing or stale scan, inconsistent SHA, failed CI, invalid model response
or unrelated patch blocks readiness. The free-plan PR path verifies the
published Sonar PR commit, stable PR identity/date, gate and official check;
it does not mislabel that identity as a branch analysis ID. A draft PR is
evidence for review, not an auto-merge. Keep checkpoints and credentials local.
The controlled benchmark is not a probabilistic model accuracy study.

## Real source repair

[See the bounded public-fork pilot](real-repository-repair.md). The first real-model candidate passed all eight regression/control cases, but the separate reviewer said REVIEW; the workflow correctly held it. [Raw attempt and failed Sonar evidence](../runs/real-repair-2026-12-22/README.md). This is not a merge approval.

## Adversarial repair challenge

Run `npm run repair:arena` for a separate finite-grammar mutation test. Open the Repair arena tab
in the offline dashboard to filter all 50 variants and see the exact
byte-level check outcomes and counterexample for each rejected guard.
See [the counterexample arena](repair-arena.md) for the exact oracle,
negative-control panel, and scope. A calibrated panel is not a published PR.

## Exact incident triage

Use `npm run triage -- upendra512/NightGuard 51271248089 1` with a configured local Tirion model. See [incident triage](incident-triage.md). Failed attempts remain REVIEW, even when the agent agrees with a stage hint; a historical successful attempt is not release readiness.

## Independently qualify the current main

`npm run qualify` repeats the exact main, current CI attempt, required job steps and official Sonar app checks. Inspect the two snapshots and IDs; HOLD if any source differs. [Scope and output contract](release-proof.md). This live proof is separate from all archived shift durations and repair gates.

## Competitive proof sprint

[Fast judge replay](competitive-proof.md) · [Executive morning decision brief](morning-decision-brief.md) · [Sponsor integration provenance](integration-provenance.md). The original shift archives remain untouched.
