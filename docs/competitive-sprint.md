# Competitive sprint · isolated branch

The December 21 validated main remains the fallback. The experimental version
pins Omega core, SDK, memory and protocol at 1.9.0 together, retaining the original
1.5.0 lockfile fixture, the prior evidence and the 1.8.1 smoke.

## One-command judge validation

After `npm ci --ignore-scripts`, run `npm run judge` to execute the tests, evidence audit and controlled benchmark together. Generate the dashboard separately; `npm run gate` verifies public main without modifying it.

## New incident investigation

Generate the offline dashboard with `npm run --silent dashboard > /tmp/nightguard.html`.
The Incidents view groups archived REVIEW observations by source, full SHA and reason.
Search by reason or commit and inspect every original JSON record. A short
smoke is not counted as a new overnight shift.

## Read-only portfolio

`npm run portfolio -- examples/portfolio.json` with the standard local Tirion setup.
Configure one to five explicit public repos, a simple branch, exact workflow
filename and optional Sonar project. Missing, stale, ambiguous or failed evidence
is REVIEW. A passing CI run alone never clears an incident; the Sonar gate and
official app must match, and the branch is reread after inference. An optional repository-scoped token is used only for NightGuard requests to GitHub; external reads remain unauthenticated. No token is passed to inference. The included external Node.js example is for
read-only validation; without a configured Sonar project it must stay REVIEW.
No repository is modified. Portfolio is a one-shot investigation, not a scheduled
multi-repo overnight daemon; exit 2 indicates one or more held findings.

## Additional bounded repair

`npm run pin-format -- /path/to/trusted/checkout` diagnoses an exact numeric
runtime file with CRLF or missing final newline. The model recommends normalization
only; deterministic code verifies the same version, rehearses the patch and its reverse in
a temporary fixture and rereads the original fingerprint. A below-minimum pin,
malformed source, changed input or unavailable/dissenting model cannot receive a patch.
The result is a reviewable draft, not remote candidate readiness; no checkout edits
or automated merges. Broader arbitrary code or dependency repairs remain out of scope.

## Live verification

The short branch-only competitive workflow runs the real checksum-pinned Tirion
and Omega 1.9.0. It checks a controlled malformed runtime fixture and two public
repositories, preserves all advice and checks the result. It is not a third
overnight shift or a claim of statistical model performance.

The [December 22 receipts](../runs/competitive-2026-12-22/README.md) retain
both real pilots, including their nonzero exit status. The retry successfully
observed both public repositories live, but the model continued to return REVIEW
on the format fixture. This correctly prevents automatic drafting. At this stage the
format-only repair remained controlled-tested, not yet proven to propose
successfully with the live model.

## Adversarial follow-up

The follow-up reviewer compares concrete OLD, NEW and MIN numeric versions,
rather than vague instructions about formatting. The same strict KEEP
requirement applies; no prior REVIEW is overridden. Removal or replacement of
the source during inference and a failed Git rehearsal return a documented hold.
The live pilot also exercises below-minimum and ambiguous dual-pin guards.

`npm run evidence` verifies fixed manifests for the historical repair, smoke,
benchmark and competitive archives, and independently checks pilot receipt
order, counts, patch semantics and exact evidence attached to a KEEP. A
successful portfolio row cannot turn a failed format pilot into a passing run.
This is a consistency audit; the linked primary GitHub logs remain the source
for hosted results.

The [third live pilot](../runs/competitive-followup-2026-12-22/README.md) passed with the revised numeric comparison, all three safety guards, reversible apply/reverse and both real portfolio rows. The actual draft still requires remote candidate checks. The first two failures remain byte-identical.

The [final audit Sonar failure](../runs/competitive-sonar-2026-12-22/README.md) is retained. The exact-key verifier now avoids ambiguous sorting; no quality condition was changed.
