# Independently verified operator correction — 3/3 restart scenarios

This is a correction to NightGuard's existing real publication code, not a
seeded defect and not a live model-authored repair. Both live Tirion attempts
returned swapped arguments and held: [first](../draft-publication-2026-12-23-first/README.md),
[feedback retry](../draft-publication-2026-12-23-retry/README.md).
The operator selected the correct bounded integration of the separately
implemented resumable transport. Candidate source is archived byte-for-byte.
The local process probe executes the actual publisher and deliberately kills
it after creating a branch, advancing the ref, or opening a draft. The persistent
simulated remote ends with one exact branch/tree/commit/advance/draft sequence
and one draft per scenario. The restarted process succeeds in 3/3 cases;
the original code failed 0/3 in both live runs.
The result does not prove exactly-once creation of unreachable Git objects or
real external GitHub writes. No reviewer approval or live Omega memory recall
is claimed, no upstream repair PR, no overnight time added. Keep main unchanged.
