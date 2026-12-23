# Safe draft publication recovery · isolated branch

## Why this matters for an overnight maintainer

The original real-repository repair transport unconditionally created a branch
on every invocation. If the process died after creating that branch, advancing
its ref or opening the draft, the next call failed with an existing branch.
This is distinct from the earlier fixed source-test checkpoint bug, and was
present in the qualified reference revision
[`b95a325`](https://github.com/upendra512/NightGuard/blob/b95a3257f4c3e7941d4de25f676614aea2e025b5/src/real-draft.mjs).

The repair reconciles remote state with the **existing approved immutable plan**:
read the exact base and repair ref, create only when absent, validate the full
candidate-parent diff including hashes and modes, use a non-forced conditional
ref advance, reread base/ref, and recover an existing exact open draft instead
of creating another. A moved base, foreign branch, wrong file, non-draft or
ambiguous PR is a HOLD, not permission to overwrite.

## Evidence method

- Real pinned source and three true OS process interruptions. The transport is
  deliberately a persistent local simulation, not a real GitHub mutation.
- Each stop occurs immediately after persisting the branch, ref advance or
  draft side effect; fresh processes then run the publisher again.
- Replaying the approved source proof on restart is deliberate. The tested
  guarantee is no duplicated **remote mutations** at these three boundaries.
- Tirion's live output is constrained to a single source integration statement.
  The larger recovery helper, probe and verifier are operator/Codex designed;
  do not describe the entire patch as model-authored.
- Omega SDK runs writer and separate reviewer; memory recall is mandatory for
  a successful agent receipt. A writer failure receives at most one feedback
  attempt; reviewer dissent is terminal.
- The first attempt remains a [HOLD](../runs/draft-publication-2026-12-23-first/README.md).
  Neither the pilot runner nor the models are granted write credentials.

## Reproduce the recovery

From this branch checkout with dependencies installed:

```bash
node test/fixtures/draft-publication-probe.mjs
npm run evidence
npm run judge
```

The three-boundary test does not contact GitHub and must not be confused with
three newly created PRs. The transport contract requires one authorized
publisher, an exact ref lookup (null only on missing ref), a complete
single-parent diff, and all matching open PRs, not only the first page.
A process killed between Git object creation and ref update may leave an
unreachable object; these tests do not prove exactly-once object creation at that
boundary. External CI and SonarQube are not implied by a local DRAFT. No
upstream publication, auto-merge, app grant or new overnight shift is part of
this experiment.

## Results and release disposition

| Stage | Outcome | Publication |
|---|---|---|
| [First live writer](../runs/draft-publication-2026-12-23-first/README.md) | 0/3 candidate recovery checks; invalid argument swap | HOLD |
| [Bounded feedback retry](../runs/draft-publication-2026-12-23-retry/README.md) | Same invalid choice; 0/3, no review invoked | HOLD |
| [Independent operator correction](../runs/draft-publication-2026-12-23-operator/README.md) | 3/3 real process restart scenarios, exact mutation sequence once | Operator-authored draft only |

The reviewer and durable recall were not reached in either live attempt.
Development review is separate from agent permission: the model did not authorize
the operator correction, and the resulting product branch must not be presented
as an autonomous repair PR. No third model retry or bypass of approval policy.
