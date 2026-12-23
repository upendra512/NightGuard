# Strict release proof — live pilot, 23 December 2026

[Hosted run 51341342457](https://github.com/upendra512/NightGuard/actions/runs/51341342457) · [Job log](https://github.com/upendra512/NightGuard/actions/runs/51341342457/job/158613117680) · [Artifact](https://github.com/upendra512/NightGuard/actions/runs/51341342457/artifacts/17664544599)

This short branch-only pilot ran **18:45:22–18:47:23 IST** (13:15:22–13:17:23 UTC), attempt 1, success. It observed the earlier qualified main `faadff04fe7475a5ecc38798cdae46bb02bc7883`, not the pilot branch `b769cba8a0357589a4f308b669737aca0eed9dd8`. No overnight execution or repository mutation occurred.

- Exact main: READY, two equal fully qualified snapshots. Both hashes: `444df2811abe5e152b884196b30d09955a5cf9ccec36cd98cc036c0400acfb6c`.
- Independent local API reads matched the hosted snapshot exactly; workflow run 51337856824, attempt 1, Node 22 job 158601289163, Node 24 job 158601288583, Sonar job 158602458430, official app check 158603331958, analysis 1da4f0b8-44da-42b5-bd2f-136693351c07.
- Real Tirion via Omega advisory: **REVIEW** (not KEEP); fresh Omega file memory recalled the exact receipt. Advisory is independent and non-authoritative, not a repair approval.
- Wrong expected SHA `d1f82e0ba85f923689589c2a23c252073e2272e6`: **HOLD**, both snapshots recorded EXPECTED_SHA, exit 2 expected and enforced by the workflow. No model call for negative control.
- Hosted JSON reconstructed from the two complete timestamped job log objects. Artifact existence and reported ZIP digest were checked; archive bytes were not downloaded. Independent local JSON is preserved separately. The SHA256SUMS verifies these archive files, not source authenticity.
- Historical receipt only; re-run `npm run qualify -- --expected <full-main-sha>` when main changes. READY does not guarantee future stability, authorize deployment, or override repair HOLD. All prior evidence is unchanged.

Archive preparation note: the initial local evidence test rejected an incomplete run-ID field from the connector wrapper. The canonical API response was used to correct the metadata; the two original receipt bodies were unchanged. This was a local archive assembly failure, not a hosted pilot failure.
