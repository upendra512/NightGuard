# NightGuard

A developer upgrades a package and its minimum Node version. The CI runner still reads an older pin from `.nvmrc`. NightGuard checks the mismatch, prepares the smallest possible repair and leaves a maintainer a patch to review in the morning.

This is a solo [Night Shift](https://www.wemakedevs.org/hackathons/nightshift) project by Upendra Singh. Work in progress.

## First milestone

- Read a repository's Node engine requirement and one version pin. Pass only validated version numbers to the agents.
- Give diagnosis and repair to separate Omega agents backed by Tirion. Persist their progress after each step.
- Recheck the suggestion with deterministic policy and an independent semver check. Reject unrelated paths and unexpected output. Keep every suggestion local.
- Show the exact before and after values, outstanding checks and human decision in a morning report.

The sample in `examples/legacy` deliberately pins Node 20.12.2 against a minimum of 22.18.0. It is a test fixture. No qualifying overnight run has been recorded.

## Development

Use Node.js 22.18.0 or later. Run `npm ci --ignore-scripts` to install the locked Omega packages and semver. The [acceptance criteria](docs/acceptance.md) define this first repair.

Tirion is the planned build tool and agent backend. Codex assisted with setup, design and the test harness. MIT licensed.
