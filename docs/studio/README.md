# Review the shift and reproduce a repair

The question for a maintainer is simple. Which alerts need a decision, and can the proposed fix survive a crash? This workflow demonstrates both with separate evidence. It never publishes a patch or opens a pull request.

## Inspect the morning review

Use Node 22.18 or newer and system Git. Run these commands from a clean checkout of NightGuard.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run evidence
(cd docs/studio && sha256sum -c SHA256SUMS)
npm run --silent dashboard > /tmp/NightGuard_Morning.html
```

Open the HTML file locally. Compare the same watchers in both snapshots. Select **Inspect decisions**, filter by **CI reconciled**, and expand **Raw observation** to see the underlying agent advice. The Repair drill tab replays recorded events. The dashboard works offline, except for links you choose to open. The export buttons include the whole selected journal. Imported observations are marked unverified and never sent to an agent. Import does not certify elapsed coverage.

| Evidence | Scope | What the data shows |
| --- | --- | --- |
| [First shift](../../runs/2026-12-18/README.md) | Complete, 6 h 22 min 32 s | 52 REVIEW decisions. 45 missing gates and 41 release flags overlapped on 34 combined checks. |
| [Second shift](../../runs/2026-12-19-50315216246/README.md) | Complete, 6 h 22 min 14 s | 52 KEEP decisions; 45 build recommendations reconciled against matching CI and Sonar; 41 package scans returned KEEP. |
| [Earlier partial snapshot](parallel.jsonl) | Partial, 11 builds and 7 release observations | 18 KEEP decisions on the same two jobs which previously returned 18 REVIEW decisions. Preserved for provenance. |
| [Handover](handover.jsonl) | Separate offline summary of each journal | The Omega reviewer returned REVIEW twice, even for the partial journal with no unresolved decisions. The app shows the dissent and leaves individual decisions intact. |

The dashboard now uses the complete second shift archive. No new Omega handover opinion was generated for that journal; the original opinion applies only to the earlier partial snapshot. The partial snapshot contains only the observation objects from [builds](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155203420697) and [releases](https://github.com/upendra512/NightGuard/actions/runs/50315216246/job/155203421242), in timestamp order. It excludes combined observations and the final report. It cannot establish the total or duration of [run 50315216246](https://github.com/upendra512/NightGuard/actions/runs/50315216246).

All 11 build reviews initially said REVIEW. CI passed at [ebc2206](https://github.com/upendra512/NightGuard/commit/ebc220627003992d89dbb86e719845c3f341e5fd), the passing Sonar analysis `cd05621c-fc73-48c3-96d6-b1ce316b650c` matched the SHA, and the watcher recorded corroboration by the official app on each observation. All seven release reviews said KEEP with four current packages. These checks concern the watched main commit. Run `npm run gate` for a fresh read of **main**.

## Reproduce the local drill

The optional Ubuntu x86-64 bootstrap downloads the pinned CLI, model and runtime into a private temporary directory and verifies each SHA-256. It requires enough RAM for two local model servers. Use a fresh directory per invocation. There is no need to start an overnight workflow.

```sh
RUNNER_TEMP="$(mktemp -d)" bash scripts/model.sh drill
RUNNER_TEMP="$(mktemp -d)" bash scripts/model.sh handover
RUNNER_TEMP="$(mktemp -d)" bash scripts/model.sh repair examples/legacy
```

With your own local Tirion profiles use `npm run drill` on Linux, `npm run handover`, or `npm run repair -- examples/legacy`. Set `NIGHTGUARD_WRITER_HOME` to the optional numerical writer profile. A label-only model cannot return a valid pin. The bootstrap creates the two profiles itself. The repair command intentionally exits 2 on a local draft with pending verification. It prints the private output directory under `~/.nightguard/writer-v1`. Keep that directory private and rerun the command on the same inputs to resume. A completed rejection remains a rejection.

### Who does what

1. The inspector accepts one regular Node version file and a narrow engine minimum. It hashes the inputs. Only validated facts reach the prompts.
2. Omega runs the diagnosis and writer in sequence, saving each checkpoint by atomic rename. Tirion runs in offline Ask mode with tools denied. The bootstrap derives the writer's two legal versions from the actual pin and engine minimum. Tirion chooses the file contents. A wrong numeric answer gets at most one Omega correction attempt.
3. An independent policy checks the diagnosis, version and path. Git tests the exact diff in a temporary fixture, verifies the engine requirement before and after, reverses the patch and checks the original bytes. No target scripts execute. The local draft carries a SHA-256 digest.
4. The optional candidate checker reads GitHub and SonarQube. Omega reviews the checks. A conservative REVIEW needs an additional official app check. An absent, stale or failing gate always blocks readiness.
5. The morning reviewer receives bounded counts via the Omega SDK. Raw model advice stays separate from the final result. Agent opinions cannot authorize a merge.

### Four actual local attempts

All four local drills used Tirion 0.5.0.983 with Qwen2.5-Coder 1.5B, llama.cpp b13432 and Omega 1.5.0. The worker process group received SIGKILL at the second agent call. The input was the intentionally outdated [legacy fixture](../../examples/legacy). The original [recovery evidence](../../runs/recovery/README.md) remains separate.

| Trace | Result after restart |
| --- | --- |
| [1](failed.jsonl) | Unbounded numeric grammar. The model reached the output budget and the writer failed. The failure checkpoint had no next step. |
| [2](blocked.jsonl) | A length limit still produced an invalid pin. Policy blocked the output. |
| [3](writer.jsonl) | A revised prompt and grammar with no leading zeroes produced 22.18.0 in one resumed call. Git verified and reversed the patch. |
| [4](repeat.jsonl) | The bootstrap's two-choice grammar reproduced the exact same edit in one resumed call. |

Both passing attempts produced patch SHA-256 `89146afd94a700544c38a2f6d53a780fcdf9033db7754a84075697df86d5be7b`. The provider outage fix keeps the last resumable checkpoint and appends the failure to the trace. Separate tests inject outages in both agents and verify that completed work is reused.

## Review an independently pushed candidate

Use a trusted, clean checkout of the exact parent commit as the first argument. Set `NIGHTGUARD_SONAR` if the project key differs from `owner_repo`. Use a configured local Tirion provider. Supply the actual branch and full lowercase commit SHA.

```sh
npm run repair -- /path/to/base owner/repo nightguard-repair/node "$CANDIDATE_SHA"
```

The verifier requires exactly one parent, one matching edit, a regular file blob, passing push CI via `tests.yml` and a passing branch analysis for that same SHA. It reads the branch again after review. Only a ready result includes a pull request body in `candidate.json`. This is a point-in-time check. Reverify before approving. A project without branch analysis stays on hold. Candidate API scenarios are tested with controlled responses. No candidate was published or certified by the local drill.

## Tirion during development

Codex implemented the integration, tests and interface. Local Tirion Ask sessions drafted parts of the verification and dashboard logic with tools denied. The generation grammar restricted the opening words to a JavaScript export or import. The candidate draft hit its token limit. This excerpt shows the stale-head bug.

```js
const areSameSha = (before, after) => {
  return before === after;
};
```

The [implemented check](../../src/candidate.mjs) compares both values against the expected SHA. [Tests](../../test/candidate.test.mjs) catch two equally stale reads, a changed analysis SHA, extra files, late pushes, missing checks and API failures. The dashboard draft also counted successful observations as KEEP regardless of their decision. The [corrected counter](../../dashboard/data.mjs) reproduces all 52 historical reviews. A separate test draft returned unrelated Python and a second generation lost its stream. Neither was used. The [regressions](../../test/dashboard.test.mjs) exercise both journal counts and recovery evidence.
