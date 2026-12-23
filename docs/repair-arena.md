# Counterexample repair arena

The earlier third-party fork pilots remain **HOLD**. This new, deliberately
separate evaluation asks a harder question: does our narrow repair gate
detect subtly incorrect guards, and does an independent model distinguish
the correct candidate from negative controls?

## Reproduce

```sh
npm run repair:arena
```

For the exact hash-pinned Bitcoin Optech fork fixture, every allowed writer
output belongs to a finite grammar: five comparisons against zero for WINDOW
and FIELD, combined by OR or AND (50 possibilities). The command:

- Runs eight real Python sample cases on the original, then on each of the
  50 generated variants (408 real executions; including all 49 mutants).
- Independently proves equivalence of the allowed grammar over the negative,
  zero and positive integer partitions. Records a concrete counterexample
  for each inequivalent expression.
- Requires the actual runtime verifier and semantic oracle to agree on the
  unique valid guard. The result is not an accuracy metric for Tirion.

[Actual local matrix, execution metadata and manifest](../runs/repair-arena-2026-12-23-local/README.md). The test suite independently replays the full matrix.

The short read-only **NightGuard repair arena** workflow downloads the same
public pinned source. The bounded Tirion writer proposes one guard through
Omega; it must be the exact unique survivor. A separate model receives
three independent, identically framed prompts with actual test facts:
two near-miss controls and the proposed candidate. Neither control label
is disclosed in the prompt. All three classifications must be correct,
and the exact panel must be recalled from Omega's durable memory. An
all-KEEP reviewer, all-REVIEW reviewer, invalid response or unavailable
provider cannot pass. No retries to obtain a desired opinion; no write
permissions or automatic publication in this experimental workflow.
Both positive and negative outcomes remain in timestamped receipts.

**Actual live result: HOLD.** [Full journal and artifact metadata](../runs/repair-arena-2026-12-23-live/README.md). Tirion selected the sole valid variant, both negative controls returned REVIEW, but the independent 7B reviewer also returned REVIEW for the valid candidate. Omega recalled the exact panel. 2/3 fixed challenges matched; the verifier held publication and the workflow exited 2. The independent archive audit replays the matrix and validates all recorded opinions. No retry to obtain a desired opinion.

This is calibration on a tiny, fixed challenge set, not proof of broad
source-repair intelligence. It does not override any existing approval,
replace the previous gate, create a PR in the target fork, or inflate
the qualifying overnight duration. Fresh real model execution and
artifact verification are separate from controlled unit tests.

## Completed-stage hardening

The original recovery recording stays byte-identical. The legacy baseline
source is now a hash-pinned test fixture so later product improvements
cannot silently change what that historical experiment replays. Current
source-repair check receipts bind all eight named outcomes to the exact
input bytes. A missing sample, stale candidate digest or inconsistent
pass flag is rejected without rerunning the completed check. The saved
Omega recall is independently read again on restart; lost memory stays
HOLD. Legacy unbound check receipts require a fresh private run directory.
This is corruption and mismatch detection, not a signature against an
attacker who controls the local filesystem. The current actual SIGKILL
probe still verifies two total checks and three controlled model calls.
