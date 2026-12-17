# NightGuard

**Catch a broken Node.js version pin before the next CI run.** A maintainer upgrades a dependency and raises the minimum Node version in `package.json`. CI still installs an older version from `.nvmrc`. NightGuard checks the mismatch, proposes a one-line diff and leaves the decision to the maintainer.

A solo [WeMakeDevs Night Shift](https://www.wemakedevs.org/hackathons/nightshift) project by Upendra Singh. This first milestone processes one repository per invocation.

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

## How it works

1. The inspector reads a bounded manifest and exactly one regular root file, either `.nvmrc` or `.node-version`. The supported format is an exact numeric version followed by LF and an engine of the form `>=x.y.z`. Complex ranges, links and ambiguous pins are refused.
2. Two agents run through Omega. The first diagnoses the mismatch. The second agent chooses between the current pin and the engine minimum. The verifier resolves UPGRADE to the engine minimum and KEEP to the current version, then checks that the action fits the facts. Tirion runs in an empty temporary directory in Ask mode with tools denied. Only validated versions and a bounded classification go into the prompts.
3. The verifier checks an allowlist, numeric ordering and the independent `semver` library. It rereads the inputs before exporting any diff. A verified proposal only proves version compatibility.
4. Each Omega checkpoint is saved by atomic rename. Rerun the same command after an interruption. Unchanged inputs reuse completed steps. If the pin or manifest changes, the CLI starts a distinct run.

Run one process at a time per target. Use a trusted local home directory. Keep checkpoints private. The timestamped `events.jsonl` records progress without raw agent replies. A completed run is cached by workflow version, path and input fingerprint.

## Build notes

Tirion with a local Qwen2.5-Coder model drafted the Omega workflow, policy and report. Codex assisted with design, integration, corrections, testing and documentation. See [acceptance criteria](docs/acceptance.md) for the checks and outstanding event evidence.

The SonarQube Cloud gate and unattended six-hour run are pending. The fixture and tests do not count as an overnight run.

[MIT license](LICENSE)
