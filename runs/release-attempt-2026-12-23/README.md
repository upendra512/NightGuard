# Post-merge attempt endpoint discrepancy — 23 Dec 2026

[PR #10](https://github.com/upendra512/NightGuard/pull/10) merged at exact main
`4ae001fbfba8c9384c69c8ff13e707d4fc0125b2`. All three [CI jobs](https://github.com/upendra512/NightGuard/actions/runs/51347102129)
and the [official Sonar check](https://github.com/upendra512/NightGuard/runs/158634978195)
succeeded. Both Node 22 and Node 24 passed 274/274 tests. Sonar analyzed the
same SHA; analysis ID `3d6666bd-ffa1-4920-baa6-307b818da8cb`.

The ordinary gate returned READY. Strict proof initially returned HOLD twice
at CI_ATTEMPT (see initial-hold.json). A separate API read found the
same completed successful run #51347102129, attempt 1, but different mutable
update timestamps: listing 13:47:22 UTC; attempt 13:47:23 UTC. This is
an overly strict comparison of mutable data, not a failed CI attempt.

Corrected local code validates both endpoint identities and success individually,
records both timestamps and rechecks each independently before completing each
snapshot. A fresh read on the **same merged main** gave READY and identical
hashes in corrected-ready.json; the correction had not yet been merged at
the time of this check. All other checks remain unchanged. No claim that
a later main is qualified until its own live verification.

The automatic [short smoke](https://github.com/upendra512/NightGuard/actions/runs/51347102191)
ran 19:14:44–19:16:28 IST (13:44:44–13:46:28 UTC), 2 attempts/2 successful
observations and both REVIEW while CI was pending and Sonar stale. No
dependency updates, no mutation. The events are exact JSON reconstructed
from the job log; artifact metadata is recorded but ZIP bytes were not
downloaded. No new overnight run; do not count the smoke towards shift duration.
