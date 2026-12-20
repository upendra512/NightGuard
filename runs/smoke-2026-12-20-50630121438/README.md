# Post-OIDC live smoke — 20 December 2026

[Workflow](https://github.com/upendra512/NightGuard/actions/runs/50630121438) ·
[Job log](https://github.com/upendra512/NightGuard/actions/runs/50630121438/job/156226788551) ·
[observed revision](https://github.com/upendra512/NightGuard/commit/61adbf3071599a959af6cfa0dfc18ffd2a87d4e6).

A one-minute configured smoke, not an overnight shift. The actual observed
window was 13:17:30.797–13:20:17.067 UTC (18:47:30.797–18:50:17.067 IST);
recorded elapsed 166061 ms, 2 attempts, 2 successes. Both observations
matched CI success, gate PASS and CI-based Sonar analysis
9581e7c2-0269-4902-a491-749fba692511 on the stable observed revision.
The official Sonar app corroborated the model's build review in both.

Both final decisions are REVIEW, reason: new releases. Omega core, SDK and
memory 1.8.1 were behind newly observed 1.8.3 patch releases. Semver 7.8.6
was current. The reviewed and specifically requested 1.8.1 versions remain
pinned; the new releases were not auto-installed or suppressed. No edits
were applied. These are correct safety signals, not failed sweeps.

The eight event payloads were extracted in order from the job log by
removing GitHub's outer timestamps. morning.md is reconstructed from them
with scripts/brief.mjs. No credentials appear in the payloads.

Artifact observations-smoke (17367632144) reports SHA-256
bd9f5b8698fbe23ccc2d417ffabba403df52136d047297eeca0047c237d15de5.
The binary artifact was not independently downloaded; SHA256SUMS verifies
this reconstruction, not the artifact ZIP.
