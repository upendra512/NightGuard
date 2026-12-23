# Live independent reviewer arena — honest HOLD

[Actions run 51271248089](https://github.com/upendra512/NightGuard/actions/runs/51271248089)
at exact branch revision `f29fb084f7a043d631b8eff3302cb03de4803456`. This separate read-only job
ran the pinned public fork source on all 50 permitted guards, with actual Python
executions. The unique runtime and semantic survivor was variant 10. The
checksum-pinned local Tirion writer selected that variant (8/8 checks).
The separate 7B local reviewer returned:

| Tested guard | Expected | Actual |
| --- | --- | --- |
| Variant 0 — misses zero window | REVIEW | REVIEW |
| Variant 10 — unique correct guard | KEEP | REVIEW |
| Variant 11 — rejects valid first field | REVIEW | REVIEW |

The raw reviewer was correct on 2/3 fixed cases but failed to approve the
valid candidate. Omega recalled the panel from disk; final decision **HOLD
(PANEL_NOT_CALIBRATED)**, process exit 2, workflow failure as designed. No branch
or PR in the target fork was published. We did not run another attempt merely
to seek approval. This is a three-case calibration challenge, not a general
model accuracy estimate and not a third overnight shift.

The recorded stage timestamps span 07:00:20.831–07:06:05.263 UTC
(12:30:20.831–12:36:05.263 IST). The runtime matrix matches the separately
archived independent local execution. The actual reviewer dissent and the
other five previous public-fork HOLDs remain intact. The writer's candidate
is validated under the finite grammar; approval still failed. The artifact's
digest and source links are recorded in sources.json. The ZIP was not
downloaded; these exact JSON stage records came from the completed job log.
