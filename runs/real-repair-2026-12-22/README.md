# Real repository repair — attempt one, HOLD

Source is the authorized Bitcoin Optech fork, commit
`7608647caa25675c56859439098c1f1eb9095e37`. No seeded defect.
[NightGuard pilot run 51114295403](https://github.com/upendra512/NightGuard/actions/runs/51114295403)
on NightGuard commit `3ce4abc5808df67a629147f587f73d998a21cb1f` executed
real Tirion with Omega SDK. Timestamped stage events are extracted unchanged
apart from the added UTC timestamp, from job 157842603705. Source and output are
public and no credentials appear in the extracted lines.

- Baseline: 4 controls pass, 4 invalid inputs silently pass incorrectly.
- Tirion diagnosis UPGRADE; writer first attempt generated the correct guard.
- Candidate: 8/8 checks pass (4 regressions, 4 controls).
- Independent reviewer returned REVIEW. Outcome HOLD, exit code 2. No remote
  target candidate or PR created and no memory approval claimed.
- Artifact 17570711554 was successfully uploaded; SHA-256
  `b1d7ed3a1805d456079e5bf79bfd2a7a630e7185785e253f5e63ee065c4fc264`.
  Artifact bytes were not downloaded.
- [PR #7 initial Sonar](https://github.com/upendra512/NightGuard/actions/runs/51114363192)
  was FAIL, security D; six actual findings recorded in sonar-first.json.
  Both Node matrix jobs passed. Fix the path and log data flows rather than
  accepting or suppressing the findings.

This is a short repair pilot, not a third overnight shift.
