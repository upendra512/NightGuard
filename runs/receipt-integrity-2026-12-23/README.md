# Completed-stage receipt integrity — actual local test output

The operator hardened the source repair flow to reject incomplete or
wrong-source receipts, inconsistent test results and lost persisted memory.
The attached raw targeted-test output is from the current hardened source,
and probe.json comes from a separate actual SIGKILL/restart process test.
The probe uses three controlled model responses, not live inference; two
completed checks run exactly once and the fresh process recalls real Omega
memory. The original operator proof and both earlier failed live writers
remain unchanged. These checks are not a new overnight run.

Reproduce: `node --test test/real-repair.test.mjs test/checkpoint-repair.test.mjs test/real-receipt.test.mjs test/real-draft.test.mjs`
and `node test/fixtures/checkpoint-probe.mjs`. Read
[receipt scope and limitations](../../docs/repair-arena.md#completed-stage-hardening).
