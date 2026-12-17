# Live interruption test

The input is the deliberately incompatible Node pin in `examples/legacy`. These records document a short recovery test. They do not contribute to the unattended run duration.

On the code in [1734667](https://github.com/upendra512/NightGuard/commit/1734667ee1024bf9cf9912cf5a71bea62763d5f2), Omega used Tirion 0.5.0.983 with a local Qwen2.5-Coder 1.5B model. The server limited generation to UPGRADE, KEEP or REVIEW. The worker had no GitHub credentials and the verifier independently checked the version.

| UTC on December 17, 2026 | Observation |
| --- | --- |
| 19:59:22 | First diagnosis began. |
| 20:00:04 | Omega saved the completed diagnosis and queued the repair. The parent sent SIGKILL to the worker group during the second call. |
| 20:00:07 | A new worker resumed from the checkpoint and made one call. |
| 20:01:43 | The verifier proposed 22.18.0. Git accepted the patch in check mode. The original file still contained 20.12.2. |

[Worker output](worker.txt) records the signal and call counts. [Workflow events](events.jsonl) show the completed steps. The [proposal](repair.patch) is inert. The private checkpoint and model messages are omitted.

## Reproduce on Linux

Configure local Tirion as described in the main README, then run `node scripts/recovery.mjs` from the repository root. The harness creates a temporary directory and signals only its own detached worker group. The model can disagree on a subsequent run. A refusal to export a patch is an acceptable safety outcome and must be shown as such.
