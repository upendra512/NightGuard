# Strict release proof

The earlier `npm run gate` checks aggregate CI, the matching Sonar analysis
and stable main. `npm run qualify` adds a stricter, explicit NightGuard
workflow contract. It is read-only and needs no model or service credentials
for the public repository:

```sh
npm run qualify -- --expected <full-main-sha>
```

A READY receipt requires two equal, fully qualified snapshots. Each checks
the exact main head, workflow ID and path, push event, identical current run
and exact run attempt, all three required jobs with distinct identities,
successful required runtime/test/evidence/coverage/quality steps, no recorded
failed steps (including continued-on-error), the exact passing Sonar analysis
ID, and the official SonarCloud GitHub app for that commit and project.
It rechecks current run and head at the end of each snapshot. Missing data,
skipped required steps, changed identity, stale analysis or an impostor
app yields HOLD. The contract is purposely fixed to NightGuard and fails closed
if the workflow structure changes. It cannot prove what arbitrary code did
inside a successful step, cryptographic provenance, or future stability.

Optional `--agent` uses the configured local Tirion CLI via Omega as a
separate bounded advisor. The label is recorded, not used to establish
readiness: this receipt is an independent factual release check, not a
repair review. READY cannot override a repair HOLD or authorize a merge.
A second Omega file-memory instance recalls the exact receipt. Existing
receipt files are never overwritten. Model opinions cannot clear missing facts.

The JSON contains both snapshots, timestamps, exact run, attempt, job and
step identities, analysis and app check IDs, SHA-256 hashes and disposition.
`auditReleaseProof` checks its structure, consistency and hashes offline.
Hashes detect corruption when compared with trusted copies, not authenticity;
re-run the online command for current qualification. A historic receipt on a
prior main is not evidence that a later revision is qualified.

The separate hosted branch pilot uses the previously qualified exact main,
not a new overnight shift. It also requests an older main SHA as a negative
control so a correct current workflow cannot qualify the wrong revision.

## Verified short pilot

[Archived receipts, provenance and hashes](../runs/release-proof-2026-12-23/README.md) show the hosted and independent local results on the previously qualified main `faadff0`: READY for exact main and HOLD for wrong expected SHA, with identical positive source snapshots. Real Tirion via Omega returned REVIEW; fresh Omega memory recalled the receipt. The dashboard's Release proof tab exposes the exact run, jobs, steps, analysis and official check.

## Attempt endpoint metadata

The run listing and exact attempt endpoint must agree on the immutable run,
attempt and validated workflow/commit scope, but their mutable update timestamps
can differ. Preserve each timestamp separately and require each endpoint to
remain unchanged on its own recheck and across both snapshots. The original
HOLD and corrected live result are retained in
[the post-merge attempt evidence](../runs/release-attempt-2026-12-23/README.md).
