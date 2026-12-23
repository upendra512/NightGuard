# Exact GitHub workflow incident responder

NightGuard's watcher answers *whether* a build requires review. The incident
responder routes an explicit workflow **run ID and attempt** to a bounded
maintenance action. It does not download raw logs, assume that a failed step's
name proves its root cause, or authorize a repair or retry.

```sh
npm run triage -- upendra512/NightGuard 51271248089 1
```

Run a locally configured Tirion model with the ten incident labels in
`scripts/model.sh`. The command retrieves only public GitHub Actions attempt
and job metadata, with a NightGuard-scoped token only for NightGuard if supplied.
It validates the run ID, attempt, repository, SHA, exact job identities, step
statuses and complete bounded listing. A second read after inference must hash
to the same normalized facts. A missing, changed, or contradictory source
cannot yield OBSERVED_SUCCESS. Explicitly select a new attempt if the run
was retried; a historical result is not the latest branch state.

Raw job names, step names and logs are not prompt content. A known exact
step name maps to a closed stage hint: PIN, TEST, QUALITY, AGENT, ARTIFACT,
SETUP or OTHER. Unknown step names are OTHER; distinct failures are MULTIPLE.
WAIT is an incomplete attempt; NO_FAILURE is a successful attempt with no
recognized failed steps. The agent classifies the bounded metadata via Omega.
Its advisory label is retained independently. Failed or uncertain attempts
always remain REVIEW; successful, stable, agreeing attempts may be labeled
OBSERVED_SUCCESS, **not release approval**. Follow the official same-revision
CI and Sonar check separately. Nothing retries, applies patches, publishes or
merges.

The read-only hosted pilot uses three actual workflow attempts: an agent
calibration HOLD, a historical SonarQube failure, and the previously verified
PR #8. It records bounded receipts, exact attempt/job identities and hashes,
and a fresh Omega file-memory instance recalls those records. A model mismatch
or incomplete source remains visible and causes pilot exit 2. These fixed
cases are not a statistically representative model benchmark or new overnight
duration.

The initial PR #9 gate failed with a high reliability issue
([official finding](https://sonarcloud.io/project/issues?pullRequest=9&open=AaKiCY9kyhlVb78T72zB&id=upendra512_NightGuard)):
implicit sort order of agent hints (src/incident.mjs line 103). The correction
orders hints by the explicit closed taxonomy, uses a direct SHA-256 digest,
and adds offline receipt and summary validation, including adversarial
tampering, duplicate identity and inconsistent status tests. No gate setting
or scoring condition was changed.

[The actual pilot, including the failure and independent source reconciliation](../runs/incident-triage-2026-12-23/README.md), is now preserved. The dashboard
CI triage tab links exact historical attempts and jobs and exposes the original model labels.
Offline build-time auditing does not establish authenticity for arbitrary new input.
