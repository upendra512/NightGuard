# NightGuard

**An overnight maintainer you can audit.** NightGuard tracks exact-commit CI, SonarQube and dependency evidence, proposes narrowly scoped repairs with Tirion, and resumes completed agent stages using Omega checkpoints. A failing verifier or independent reviewer blocks publication, even when the model is confident. It never auto-merges.

A solo [WeMakeDevs Night Shift](https://www.wemakedevs.org/hackathons/nightshift) project by Upendra Singh. The overnight watcher also checks CI, SonarQube Cloud and new releases of the four public packages NightGuard uses.

[Morning report and verification](docs/verification.md) · [Overnight journal](runs/2026-12-18/README.md) · [Pull-the-plug test](runs/recovery/README.md) · [SonarQube Cloud](https://sonarcloud.io/project/overview?id=upendra512_NightGuard) · [CI](https://github.com/upendra512/NightGuard/actions/workflows/tests.yml)

**The first shift raised 52 alerts in 6 h 22 min.** Two problems accounted for all of them. SonarQube had no result for the watched commit and the release agent flagged four current packages. The [next live check](https://github.com/upendra512/NightGuard/actions/runs/50268467138) recorded two KEEP decisions on a newer commit with independent evidence. The original alerts remain in the journal.

**[The second shift](runs/2026-12-19-50315216246/README.md) covered 6 h 22 min without gaps.** All 52 observations finished as KEEP. The journal retains 45 initial build warnings, each reconciled against CI and Sonar evidence for the same commit. All 41 package scans returned KEEP directly. [Read the report](runs/2026-12-19-50315216246/morning.md) or [compare the two shifts](runs/2026-12-19-50315216246/README.md#what-changed-between-shifts).

[Final judge evidence map](docs/final-judge-map.md) · [Judge quickstart](docs/judge-quickstart.md) · [Controlled fault benchmark](runs/benchmark-2026-12-21/README.md) · [Live isolated repair evidence](runs/repair-2026-12-21/README.md)

## Fast judge replay and maintainer brief

Run `npm run judge:proof` after installing dependencies to audit the original
shifts, replay the archived wrong-SHA rejection, execute a real SIGKILL
recovery probe with controlled model advice, and compare the original and
current Sonar-check identity logic. No API credentials required.
[Competitive proof](docs/competitive-proof.md) · [Morning decision brief](docs/morning-decision-brief.md) ·
[Actual Tirion/Omega integration provenance](docs/integration-provenance.md).

## Exact release qualification

Run `npm run qualify -- --expected <full-main-sha>` for two complete read-only snapshots of the exact main, CI attempt and required steps, coverage, Sonar analysis and official app check. A missing or changed fact yields HOLD, even if the optional Tirion advisor says KEEP. [Strict release proof and limitations](docs/release-proof.md) · [Verified hosted and independent local receipts](runs/release-proof-2026-12-23/README.md).

## Evaluate NightGuard in two minutes

| Verified capability | Inspect or reproduce |
| --- | --- |
| Two continuous, unattended 6h22m shifts; 104 completed observations | [Raw journals and timing](docs/final-judge-map.md) |
| Real worker termination, recovery from durable checkpoints | [Recovery trace](runs/recovery/README.md) · [completed-stage SIGKILL regression](runs/checkpoint-repair-2026-12-23-operator/README.md) |
| Exact-code candidate CI and Sonar gate | [Controlled runtime-pin repair PR #4](https://github.com/upendra512/NightGuard/pull/4) |
| Real public-fork repair proposals; independent reviewer dissent retained | [All five earlier attempts](docs/real-repository-repair.md) |
| Adversarial repair oracle, 50 finite grammar variants | [Counterexample arena](docs/repair-arena.md) · [actual matrix](runs/repair-arena-2026-12-23-local/README.md) · `npm run repair:arena` |

From a fresh checkout, `npm ci --ignore-scripts && npm run judge` reproduces
the tests, evidence audit and controlled benchmark. `npm run gate` verifies
current main online. The arena executes real Python samples; its controlled
unit tests are not an inference benchmark. The [new live arena](runs/repair-arena-2026-12-23-live/README.md) is a separate read-only experiment: the Tirion writer selected the unique valid guard, the separate reviewer matched 2/3 fixed challenges, and Omega recalled the panel. Final HOLD; we did not overwrite dissent or publish a target PR.

## Explore the verified repair workflow

[Open the walkthrough and live traces](docs/studio/README.md). After installing dependencies, run `npm run --silent dashboard > /tmp/NightGuard_Morning.html` and open the file locally. Compare both complete shifts, inspect individual model decisions, and replay a worker crash, the saved Omega checkpoint and Tirion’s one-line repair. The separate candidate check holds the draft until CI and SonarQube agree on the candidate SHA, including same-repository pull-request analysis on the free plan.

## Investigate incidents across repositories

[Competitive sprint guide](docs/competitive-sprint.md) introduces the offline incident explorer, an explicit read-only public repository portfolio, and a second bounded repair for exact runtime pin files with invalid line endings. [Initial failed live pilots](runs/competitive-2026-12-22/README.md) · [Successful adversarial follow-up](runs/competitive-followup-2026-12-22/README.md). The [latest archived smoke](runs/smoke-2026-12-21-50869531626/README.md) keeps the actual 1.9.0 release alerts; it does not add overnight duration.

## Route individual CI incidents

Inspect a specified GitHub run attempt with `npm run triage -- owner/repo run-id attempt`.
NightGuard separates failed runtime-pin, test, quality, agent, artifact and setup stages,
bounds all model input to normalized facts, and rechecks the exact attempt after inference.
A historical success never approves a newer release; no retry or merge is automatic.
[Incident responder and live experiment](docs/incident-triage.md).
The [three-attempt hosted pilot](runs/incident-triage-2026-12-23/README.md) exposed two false-clear model labels.
Both failed attempts remained REVIEW; all three source receipts independently matched, and Omega recalled them.
The pilot failed its calibration check (1/3), and is available in the offline dashboard.

## Compatibility and coverage

The three Omega runtime packages are pinned together at **1.9.0**. The
[upgrade notes](docs/upgrade-2026-12-20.md) document the prior 1.8.1 migration; the [competitive sprint guide](docs/competitive-sprint.md) covers the new 1.9.0 migration. Both are separate from the historical 1.5.0 observations. The latest
[pre-upgrade smoke check](runs/smoke-2026-12-20-50604695311/README.md) kept
real release alerts. Historical replay uses its own exact lockfile. The [post-upgrade smoke check](runs/smoke-2026-12-20-50605684409/README.md) succeeded with two verified KEEP decisions and all four pins current.

On Node 24, run `npm run test:coverage` to execute the suite and generate
`coverage/lcov.info`, including unexecuted source files. CI also runs
the normal suite on Node 22.18.0. The [CI-based coverage integration](docs/sonar-coverage-2026-12-20.md) imports that same report into SonarQube. Coverage minimums are 85% lines, 90%
branches and 90% functions. The browser-like integration tests use a DOM
implementation and execute the actual dashboard script.

## Verify it without a model

From the repository root, use Node.js 22.18.0 or later and Git in a [standard install location](src/git.mjs). After installation the tests and archive checks run offline.

```sh
npm ci --ignore-scripts
npm test
npm run evidence
node scripts/brief.mjs runs/2026-12-18/events.jsonl
```

For the **current** public repository run `npm run gate`. This read-only network check prints the main SHA, CI result, Sonar analysis ID, analyzed revision and a second read of main. Exit 0 requires all checks to agree. Exit 2 means the evidence is insufficient or a check failed. Exit 1 means the command could not complete. GitHub Actions now imports LCOV using short-lived, repository-bound SonarQube OIDC credentials; the official Sonar app publishes the analysis result. The command reads public data without a Sonar token.

## What the tests exercise

The tests run real Omega workflows with controlled model replies. One launches a child process, kills it during its second agent call, resumes the saved checkpoint and checks that the diagnosis is not repeated. It runs `git apply --check` on the resulting diff and confirms the input file did not change.

## Run with a local model

1. Install [Tirion](https://www.tirioncode.com/docs/) and configure a [local model](https://www.tirioncode.com/docs/local-models/) for Ask mode. Start its server on loopback. The integration uses Tirion 0.5.0.983 flags and runs with external model connections disabled.
2. From this checkout run `npm start -- ./examples/legacy`. This sample intentionally pins 20.12.2 against an engine minimum of 22.18.0. Replace the path with a trusted checkout for a real scan.
3. Open the printed run directory under `~/.nightguard/`. Read `morning.md` and inspect `repair.patch` if one was produced. Review before applying anything. No command in NightGuard pushes or merges changes.

| Decision | What happened |
| --- | --- |
| PROPOSE | Both checks agree. The patch targets the declared minimum. |
| SKIP | The current pin already satisfies the engine range. |
| REVIEW | The agents or the checks disagree. No patch is written. |
| BLOCK | A proposed value or file is outside policy. No patch is written. |

A small model may return prose instead of the requested label or version. NightGuard rejects such a response. The CLI exits 2 for an unverified decision and 1 on execution errors.

## Watch this repository

With Tirion configured as above, run this from a clean Git checkout of NightGuard on main.

```sh
npm run shift -- full 370 10
```

The two numbers are the duration and interval in minutes. There is an immediate scan and a final scan at or after the deadline. In full mode, an exact match passes the Node pin check without inference. Other pins use a repair decision cached by revision and file fingerprint. Two Omega reviewers take fresh observations each time.

- The CI reviewer checks the main push to `tests.yml` for the exact observed commit. SonarQube results must match the same revision and analysis ID. Missing, stale and failed gates all require review. If the model asks for review despite a clean result, the watcher also requires the official Sonar app’s successful GitHub check for that project, branch and SHA to clear the flag. It rereads main after inference before returning KEEP. The public project key defaults to `upendra512_NightGuard` and can be set with `NIGHTGUARD_SONAR`.
- The package reviewer compares the four direct pins to stable npm releases. It distinguishes major, minor and patch updates, and flags a pin ahead of the registry. A REVIEW on four current pins can be cleared only after matching all four names and exact versions against npm and both the root and installed records in the lockfile. The fixed list of names prevents sending private dependency names to npm.
- The reviewers see only bounded categories and counts. A source failure, changed revision, rejected answer or outstanding repair keeps the combined result at REVIEW. Read the **Reason** column first. KEEP describes this observation only.

A single observation can have multiple reasons. If the gate is missing and the release reviewer flags four current packages, the report preserves both findings. Invalid model answers are labeled separately.

To check the release reviewer with your local model, run `node scripts/recheck-releases.mjs`. It reads the first package observation from the [December 18 journal](runs/2026-12-18/events.jsonl), then simulates one patch release and one missing registry result. It prints the model advice and final decision separately. An unexpected decision sets exit code 1. This diagnostic makes no registry requests and leaves the journal unchanged. In a local replay, Qwen2.5-Coder 1.5B flagged the four current pins again. The [recorded replay](docs/checks/replay.jsonl) kept that advice and reached KEEP, REVIEW, REVIEW after validation. Only the first case had complete matching evidence.

The output directory contains `morning.md` and a timestamped `events.jsonl`. Keep the separate local pin checkpoints private. A new invocation starts a fresh clock. Modes `ci` and `packages` let you run either reviewer separately.

The [live check](https://github.com/upendra512/NightGuard/actions/workflows/probe.yml) uses a checksum-verified local model on GitHub Actions. Its short smoke test exercises real APIs and model calls. Success means the watcher produced observations. Check the report separately for findings. The model server restricts generated labels to KEEP, UPGRADE or REVIEW. The policy still checks each answer.

## Run overnight

Start [NightGuard overnight](https://github.com/upendra512/NightGuard/actions/workflows/night.yml) manually on main. The standard hosted runner has a six-hour limit per job. A CI watcher runs for 95 minutes while the release watcher runs for 55. Once the release watcher finishes, a combined watcher takes over for 325 minutes. The overlap allows for model setup and queue time. All jobs run against one checkout revision with read-only permissions. No recurring schedule is installed.

The final job combines the three journals, checks the timestamps against monotonic elapsed time, and counts overlapping time once. It flags any gap between jobs, a continuous span under six hours, or more than 25 minutes between completed observations in a job. The 25-minute threshold is a project safeguard. Individual failures remain in the report. The combined artifact is named `nightguard-morning`. Inspect the raw events and compare the workflow timestamps before publishing a log. A timing check alone cannot establish the quality of a repair or a SonarQube pass.

To group repeated findings from the published shift, run the following command. The summary groups observations by the entire commit SHA and exact reason. Its first and last times are UTC. The full table follows, including every decision in the original journal.

```sh
node scripts/brief.mjs runs/2026-12-18/events.jsonl
```

Use `node scripts/brief.mjs - < path/to/events.jsonl` for a new journal. The only file argument accepted directly is the archive above.

The [live crash test](runs/recovery/README.md) uses the legacy example and its own private checkpoint. Run `node scripts/recovery.mjs` to reproduce it on Linux.

## How it works

1. The inspector reads a bounded manifest and exactly one regular root file, either `.nvmrc` or `.node-version`. The supported format is an exact numeric version followed by LF and an engine of the form `>=x.y.z`. Complex ranges, links and ambiguous pins are refused.
2. Two agents run through Omega. The first diagnoses the mismatch. The second agent chooses between the current pin and the engine minimum. The verifier resolves UPGRADE to the engine minimum and KEEP to the current version, then checks that the action fits the facts. Tirion runs in an empty temporary directory in Ask mode with tools denied. Only validated versions and a bounded classification go into the prompts.
3. The verifier checks an allowlist, numeric ordering and the independent `semver` library. It rereads the inputs before exporting any diff. A verified proposal only proves version compatibility.
4. Each Omega checkpoint is saved by atomic rename. Rerun the same command after an interruption. Unchanged inputs reuse completed steps. If the pin or manifest changes, the CLI starts a distinct run.

Run one process at a time per target. Use a trusted local home directory. Keep checkpoints private. The timestamped `events.jsonl` records progress without raw agent replies. A completed run is cached by workflow version, path and input fingerprint.

## Build notes

Tirion with local Qwen2.5-Coder helped draft the Omega workflow, policy, reports, timer, reviewers and data source adapters. See the [Tirion draft and corrections](docs/verification.md#what-tirion-wrote) and [acceptance criteria](docs/acceptance.md). At runtime Omega sends the diagnosis and repair decisions to Tirion. A deterministic verifier constructs the actual diff. The public gate covers the analyzed revision only. A proposed patch still needs its own CI and quality checks after review.

Codex assisted with design, integration, corrections, reliability tests, SonarQube setup, documentation and demo production.

[MIT license](LICENSE)

### Real-repository source repair (bounded pilot)

[Real repository repair workflow](docs/real-repository-repair.md) documents the
new public-fork fail-before/pass-after pilot, constrained local Tirion writer,
independent Omega reviewer, durable stage receipts and Omega memory recall.
A draft is never a merge approval. The live pilot result is reported separately
from deterministic tests.

### Final-day recovery proof

The real Python fork repair remained HOLD in all five live attempts. Separately,
the crew reproduced its own duplicate-completed-test defect by physically killing
a child process and resuming it. The two live writers proposed a no-op and a partial
repair (4 and 3 test-stage executions, required 2). Both were rejected.
The [operator correction and actual SIGKILL proof](runs/checkpoint-repair-2026-12-23-operator/README.md)
reduce executions to 2 while retaining the actual historic failures. The committed
test verifies this on every Linux CI run; its model replies are controlled.
No external repair PR, auto-merge, or additional overnight run is claimed.

### Isolated development: recoverable repair publication

The [draft publication recovery proof](docs/draft-publication-recovery.md)
reproduces a real publisher restart defect and preserves both rejected live
Tirion proposals alongside an independently tested operator correction.
Three controlled GitHub-transport interruption scenarios recover without
duplicate completed mutations. These are short tests with actual process
termination and a simulated transport, not extra overnight work or successful
autonomous third-party repair PRs. Keep release qualification tied to main.

### Pinned real-repository transaction-counter repair (separate experimental branch)

See [first live held receipt](runs/2026-12-23-tx-type-repair-51375575204/README.md):
the live Tirion writer improved a Bitcoin Optech fork's exact shell counter from
3/8 to 8/8 cases, but independent model review mispredicted the old count.
No repair was published from that failed attempt. A separate reviewer protocol
retains that original dissent, explicitly distinguishes substring from whole-line
grep semantics, and requires six independent real command-output predictions
(including the original challenge). The original threshold has not been relaxed.
This experiment is separate from the qualified release and the historical overnight shifts.

The [second live review](runs/2026-12-23-tx-type-rereview-51377125219/README.md)
matched just 1/6 predictions and also returned HOLD. No third review or
publication is attempted for that candidate. Both model failures are retained.

### Distinct background-worker exit-status defect

The same pinned real source has an independent defect: bare Bash `wait`
without operands masks nonzero child exit statuses. A separate bounded
repair pilot collects every PID and tests exit status **and** completion
count using actual background processes (no full Bitcoin node). It requires
an agent-selected one-line wait statement that preserves any prior failure,
all seven cases passing, an independent larger-model prediction on three
held-out process outcomes, and durable Omega recall. A failed model
prediction or any regression must hold publication. No prior review is
reclassified by this separate experiment.

The [first worker-status run](runs/2026-12-23-worker-status-51379342081/README.md)
held, because the 1.5B writer selected a fail-fast wait and completed only
one of three workers before the parent failed. The bounded escalation
reuses that actual counterexample and an individually SHA-pinned 7B writer
and distinct 3B reviewer. All original tests, review challenge and
memory requirements remain unchanged. No candidate is published merely
because an operator can reproduce a local passing alternative.
