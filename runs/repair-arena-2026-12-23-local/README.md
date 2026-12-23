# Repair arena — local deterministic mutation record

This is an actual local execution, not an overnight run or model accuracy
claim. The pinned public fork's original eight cases yielded four passing
positive controls and four reproduced invalid-argument failures. All 50
allowed guards were executed against the eight real Python samples. 49
mutants were rejected; exactly one passed all eight. The independent
integer-sign oracle agrees and records a counterexample for each reject.
The source and execution hashes are in execution.json. See
[the experimental design](../../docs/repair-arena.md). Previous real
repair attempts remain HOLD. No external branch, PR or merge was created.

Reproduce using `npm run repair:arena` from the repository root.
