# NightGuard competitive proof

## Judge in one command

After installing with `npm ci --ignore-scripts` (Node 22.18+, Git and Python 3 on Linux):
 
```sh
npm run judge:proof
```

The command is offline and needs no model credential. It verifies historical
manifests and raw observation windows, replays both the archived positive and
wrong-SHA release receipts, then really sends SIGKILL to its disposable child
and resumes the saved Omega stages. It also executes actual JavaScript from the
immutable original production source and the current production module against
the same controlled check responses. Add `-- --json` for structured output.
The command exercises mechanics using controlled advice and API replies, not
live inference or fresh Sonar. Run `npm run judge` for the entire test suite and
`npm run gate` for a fresh read-only main gate.

## The real source defect

[Qualified original source at 77c1395](https://github.com/upendra512/NightGuard/blob/77c1395a04ca02df78d1f3e1a667f24f5af1594b/src/github.mjs)
used `URLSearchParams.get()` when corroborating an official Sonar check. That
returns the first value even when the same key occurs twice; a mixed branch/PR
URL could also satisfy one selector. On actual unchanged code, an independent
54-case test of the parameter counts (0, 1 or 2 of each) produced 22 false clears.
A corroboration signal must be unambiguous, even if the app ID, SHA, conclusion
and origin all look valid.

The project had **zero open Sonar issues** on main at the start of this sprint
([public Issues page](https://sonarcloud.io/project/issues?id=upendra512_NightGuard)).
This is a reproduced source logic defect, not a Sonar-reported issue closure,
a claim of an actual malicious response, or a seeded overnight fault. The six
incomplete conjunctive variants still produce false clears; exactly one of the
seven permitted variants satisfies the independent count oracle. Existing
quality rules, coverage minima and official app checks are not removed.

The [bounded pilot](../scripts/sonar-context-pilot.mjs) runs Tirion triage, a
constrained expression writer and a separate larger reviewer through the Omega
SDK. No model receives repository write permissions. A new FileMemoryStore
instance checks the exact persisted review receipt. The model can only select
a finite expression; it cannot write arbitrary JavaScript, change tests or
publish. A correct test outcome alone does not approve a live draft if the
reviewer disagrees. All live attempt results are retained separately, including HOLD.

## Actual initial refusal and independent operator correction

[Live pilot](../runs/sonar-context-2026-12-23-first/README.md) returned REVIEW
at triage, so the workflow exited HOLD before the writer or reviewer was
invoked. All model hashes and the exact raw decision are preserved. An operator
applied only the unique independently verified expression (candidate SHA-256
`bc3ac301b32d33d0ee1231a4c39c8b91d6f4a7fcd216b369c910c06d9639d120`).
[Operator proof, actual replay, and initial failed Sonar gate](../runs/sonar-context-2026-12-23-operator/README.md). The strict main qualifier was separately hardened against duplicate keys;
the monitor and PR verifier have end-to-end regression cases. The separate
[advisory panel](../scripts/sonar-context-panel.mjs) does not overturn the
live HOLD or authorize a merge, even if its writer and reviewer agree. The [actual panel](../runs/sonar-context-2026-12-23-panel/README.md) selected an incomplete expression; the independent reviewer matched two of three cases (conservative rejection of the correct candidate). Omega successfully recalled the panel. Final HOLD; no publication approval.

## Judge evidence cards

| Claim | Reproducible evidence | Boundary |
|---|---|---|
| Two continuous overnight observations | [Shift 1](../runs/2026-12-18/README.md) · [Shift 2](../runs/2026-12-19-50315216246/README.md) | 104 observations, not 104 repairs |
| Independent exact-SHA rules | [Release proof](../runs/release-proof-2026-12-23/README.md) · `npm run judge:proof` | Archived READY is not current authorization |
| Real recovery | [Actual live SIGKILL trace](../runs/recovery/README.md) · [newer process probe](../runs/receipt-integrity-2026-12-23/README.md) | New replay uses controlled model responses |
| Real bounded repair | [Controlled pin PR](https://github.com/upendra512/NightGuard/pull/4) · [real public fork attempts](real-repository-repair.md) | Operator applied pin proposal; fork attempts held |
| Independent rejection | [50 Python variants and live panel](repair-arena.md) · [CI triage](incident-triage.md) | Live reviewer did not pass all controls |
| Official quality | [Sonar project](https://sonarcloud.io/project/overview?id=upendra512_NightGuard) · [Actions](https://github.com/upendra512/NightGuard/actions) | Match the exact SHA; verify again after merge |

## Executive brief and sponsor trace

[Morning decision brief](morning-decision-brief.md) separates what a maintainer
should do now from archived events and controlled exercises.
[Integration provenance](integration-provenance.md) points to actual Tirion
and Omega evidence rather than counting library imports as autonomous repairs.
