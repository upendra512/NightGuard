# Second public-fork model repair: HOLD

[Live run 51115580338](https://github.com/upendra512/NightGuard/actions/runs/51115580338)
at `bdec04f2db114f03d6f54ae4e0d3aa2e21974ca7`. The compact event log is the
exact public stage output with UTC timestamps from job 157847140608.
Writer guard code 10 is the bounded `WINDOW <= 0 or FIELD < 0` check.
Four invalid cases fail against the pinned base; 8/8 cases pass on the
agent candidate. The separate reviewer again returned REVIEW (code 1).
The workflow held and exited 2; no fork PR, approval, or memory success claimed.
Raw full private stage receipts were uploaded as [artifact 17569399543](https://github.com/upendra512/NightGuard/actions/runs/51115580338/artifacts/17569399543)
with reported artifact SHA-256 `d981c05ec0f1863659af414c606013d19dd7f6be3d0af9caee4c27c0cdb59c4b`.
Artifact bytes were not downloaded.

The accompanying [CI run 51115595686](https://github.com/upendra512/NightGuard/actions/runs/51115595686)
failed both Node jobs because the test still expected 28 verified supporting
files rather than 31. The archive manifest itself verified; the assertion
was corrected to the new exact count and added specific HOLD checks.
