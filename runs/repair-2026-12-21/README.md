# Live isolated repair · 21 December 2026

This is a controlled fault injection, not a new overnight shift or a real upstream incident. The fixed main branch was not edited.

- [Broken SHA](https://github.com/upendra512/NightGuard/commit/63f2c4d152bd0a272f916cca4ddc17840b90ffda): Node 20.12.2 vs minimum 22.18.0.
- [Both CI jobs rejected the broken pin](https://github.com/upendra512/NightGuard/actions/runs/50862387891). Exact failure lines are in sources.json.
- [Actual Tirion + Omega draft](https://github.com/upendra512/NightGuard/actions/runs/50862387886): PROPOSE 22.18.0, verified=true, zero revisions; patch SHA-256 89146afd94a700544c38a2f6d53a780fcdf9033db7754a84075697df86d5be7b. Nine timestamped JSON records extracted from completed job logs are retained in draft.jsonl.
- The exit-2 local hold was expected. The isolated [candidate commit](https://github.com/upendra512/NightGuard/commit/474b44bd35ee8536e09ff2b6065e2db2edf7671f) applies only the verified one-line change, by the operator, not by the agent.
- [Draft PR #4](https://github.com/upendra512/NightGuard/pull/4), never merge. [Candidate CI](https://github.com/upendra512/NightGuard/actions/runs/50863112653), [PR analysis](https://github.com/upendra512/NightGuard/actions/runs/50863126806), [candidate evidence job](https://github.com/upendra512/NightGuard/actions/runs/50863112750). Final readiness requires successful checks and the live reviewer; do not infer it from the draft alone.

The JSON records retain all emitted draft events and proposal. The CI excerpts are limited to the actual failure and exit code; original logs are linked. The archived records were reviewed for secrets.

## Final verified receipt

The second actual Tirion/Omega run reproduced the same patch hash. At
18:00:54.959 UTC (23:30:54.959 IST), the receipt returned **ready=true**,
with CI success on the exact candidate SHA and PASS for Sonar pull request 4
(identity f0f5b812-6fdd-4189-80e0-b73bc4d98e14, analysis 17:56:08 UTC).
Omega initially advised REVIEW; it was independently corroborated by the
official [SonarCloud check](https://github.com/upendra512/NightGuard/runs/156991158535)
and stable branch/PR head. candidate.jsonl keeps the original raw advice,
checkpoint events, and final review body. No merge or agent write was performed.
