# What a repair must prove

The first use case covers repositories that pin a single Node version in a root file. The input scope is deliberately narrow. A complex engine range requires a human decision.

| Check | Expected behavior |
| --- | --- |
| Node 20.12.2, engine >=22.18.0 | Reproduce the mismatch. A proposal may replace the pin with 22.18.0 only. |
| Node 22.9.0, engine >=22.18.0 | Compare numeric components. 9 is less than 18. |
| Node 24.1.0, engine >=22.18.0 | Leave the newer pin alone. |
| Pin is a symlink, file is a workflow, or value has extra lines | Reject the repair. Never follow the link or expose file contents to the model. |
| Agent answers with commands, prose or an unrelated pin | No patch. Tell the reviewer what failed validation. |
| Process dies between diagnosis and repair | Resume the Omega checkpoint. Only unfinished work may run again. |
| Source changes after inspection | Invalidate the old decision. Do not write a patch for a different input. |
| SonarQube is unavailable | Surface the unknown state. Never claim a passing quality gate. |

## Evidence for the event

Keep the real six-hour run separate from the crash experiment. Use a fresh run folder for each. Preserve the timestamps and record the stop, restart and completed steps on screen. Before publishing, check the log for private paths and secrets. No replay, unit test or sample counts as an overnight run.
