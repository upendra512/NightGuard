# NightGuard

**Catch a broken Node.js version pin before the next CI run.** A maintainer upgrades a dependency and raises the minimum Node version in `package.json`. CI still installs an older version from `.nvmrc`. NightGuard checks the mismatch, proposes a one-line diff and leaves the decision to the maintainer.

A solo [WeMakeDevs Night Shift](https://www.wemakedevs.org/hackathons/nightshift) project by Upendra Singh. The overnight watcher also checks CI, SonarQube Cloud and new releases of the four public packages NightGuard uses.

## Try the tests

Use Node.js 22.18.0 or later and Git. Tests make no API calls.

```sh
npm ci --ignore-scripts
npm test
```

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

- The CI reviewer checks the main push to `tests.yml` for the exact observed commit. SonarQube results must match the same revision and analysis ID. Missing, stale and failed gates all require review. The public project key defaults to `upendra512_NightGuard` and can be set with `NIGHTGUARD_SONAR`.
- The package reviewer compares the four direct pins to stable npm releases. It distinguishes major, minor and patch updates, and flags a pin ahead of the registry. The fixed list of names prevents sending private dependency names to npm.
- The reviewers see only bounded categories and counts. A source failure, changed revision, rejected answer or outstanding repair keeps the combined result at REVIEW. Read the **Reason** column first. KEEP describes this observation only.

A single observation can have multiple reasons. If the gate is missing and the release reviewer flags four current packages, the report preserves both findings. Invalid model answers are labeled separately.

To check the release reviewer with your local model, run `node scripts/recheck-releases.mjs`. It reads the first package observation from the [December 18 journal](runs/2026-12-18/events.jsonl), then simulates one patch release and one missing registry result. It prints the model advice and final decision separately. An unexpected decision sets exit code 1. This diagnostic makes no registry requests and leaves the journal unchanged. In a local replay, Qwen2.5-Coder 1.5B flagged the four current pins again. The alert is visible even when a CI issue also occurs.

The output directory contains `morning.md` and a timestamped `events.jsonl`. Keep the separate local pin checkpoints private. A new invocation starts a fresh clock. Modes `ci` and `packages` let you run either reviewer separately.

The [live check](https://github.com/upendra512/NightGuard/actions/workflows/probe.yml) uses a checksum-verified local model on GitHub Actions. Its short smoke test exercises real APIs and model calls. Success means the watcher produced observations. Check the report separately for findings. The model server restricts generated labels to KEEP, UPGRADE or REVIEW. The policy still checks each answer.

## Run overnight

Start [NightGuard overnight](https://github.com/upendra512/NightGuard/actions/workflows/night.yml) manually on main. The standard hosted runner has a six-hour limit per job. A CI watcher runs for 95 minutes while the release watcher runs for 55. Once the release watcher finishes, a combined watcher takes over for 325 minutes. The overlap allows for model setup and queue time. All jobs run against one checkout revision with read-only permissions. No recurring schedule is installed.

The final job combines the three journals, checks the timestamps against monotonic elapsed time, and counts overlapping time once. It flags any gap between jobs, a continuous span under six hours, or more than 25 minutes between completed observations in a job. The 25-minute threshold is a project safeguard. Individual failures remain in the report. The combined artifact is named `nightguard-morning`. Inspect the raw events and compare the workflow timestamps before publishing a log. A timing check alone cannot establish the quality of a repair or a SonarQube pass.

To group repeated findings from the published shift, run the following command. The summary groups observations by the entire commit SHA and exact reason. Its first and last times are UTC. The full table follows, including every decision in the original journal.

```sh
node scripts/brief.mjs runs/2026-12-18/events.jsonl
```

The [live crash test](runs/recovery/README.md) uses the legacy example and its own private checkpoint. Run `node scripts/recovery.mjs` to reproduce it on Linux.

## How it works

1. The inspector reads a bounded manifest and exactly one regular root file, either `.nvmrc` or `.node-version`. The supported format is an exact numeric version followed by LF and an engine of the form `>=x.y.z`. Complex ranges, links and ambiguous pins are refused.
2. Two agents run through Omega. The first diagnoses the mismatch. The second agent chooses between the current pin and the engine minimum. The verifier resolves UPGRADE to the engine minimum and KEEP to the current version, then checks that the action fits the facts. Tirion runs in an empty temporary directory in Ask mode with tools denied. Only validated versions and a bounded classification go into the prompts.
3. The verifier checks an allowlist, numeric ordering and the independent `semver` library. It rereads the inputs before exporting any diff. A verified proposal only proves version compatibility.
4. Each Omega checkpoint is saved by atomic rename. Rerun the same command after an interruption. Unchanged inputs reuse completed steps. If the pin or manifest changes, the CLI starts a distinct run.

Run one process at a time per target. Use a trusted local home directory. Keep checkpoints private. The timestamped `events.jsonl` records progress without raw agent replies. A completed run is cached by workflow version, path and input fingerprint.

## Build notes

Tirion with a local Qwen2.5-Coder model drafted the Omega workflow, policy, reports, timer, reviewers and data source adapters. Codex assisted with design, integration, corrections, testing and documentation. See [acceptance criteria](docs/acceptance.md) for the checks and outstanding event evidence.

See the [December 18 overnight log](runs/2026-12-18/README.md). Three overlapping jobs recorded **6 h 22 min of continuous coverage**. All 52 observations completed. Each was held for review because the SonarQube gate was missing or the model flagged current packages. The run establishes monitoring duration only.

[MIT license](LICENSE)
