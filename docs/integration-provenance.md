# Integration provenance · actual calls and receipts

NightGuard uses the pinned Tirion CLI 0.5.0.983, its Ask-mode tool isolation,
and local loopback Qwen models; three Omega packages are pinned at 1.9.0 now.
Older overnight observations used 1.5.0. The values are not retroactively
rewritten after package upgrades. Other development tooling was also used.

| Evidence | Tirion role | Omega role | Result and limitation |
|---|---|---|---|
| [Overnight #1](../runs/2026-12-18/README.md), [#2](../runs/2026-12-19-50315216246/README.md) | Build/dependency advice | Agent workflow/checkpoint and event orchestration | 104 real observations; no edits |
| [Real live worker interruption](../runs/recovery/README.md) | Diagnosis and repair proposal | Saved diagnosis, resumed pending task | SIGKILL; original source unchanged |
| [Controlled broken pin](../runs/repair-2026-12-21/README.md) | Bounded Node pin writer | Repair workflow | Operator materialized exact candidate; CI and Sonar passed; draft not merged |
| [Five real fork attempts](real-repository-repair.md) | Python guard writer, independent model reviewer | Stage receipts and persisted memory | All held; actual 8/8 test candidate not enough |
| [Independent live panel](../runs/repair-arena-2026-12-23-live/README.md) | Writer + separate 7B reviewer | Agent calls and recalled panel | 2/3; HOLD, no publication |
| [Live CI incident triage](../runs/incident-triage-2026-12-23/README.md) | Exact-attempt advice | Orchestration and durable receipts | 1/3 labels; two false clears refused |
| [Live historical release proof](../runs/release-proof-2026-12-23/README.md) | Advisory read-only opinion | Persisted/recalled strict receipt | REVIEW advice; exact release facts independently corroborated |
| [Sonar-context pilot](competitive-proof.md) | Bounded expression and separate review | SDK calls and memory recall | [Initial live HOLD](../runs/sonar-context-2026-12-23-first/README.md); writer not reached; [Separate live advisory panel](../runs/sonar-context-2026-12-23-panel/README.md): incorrect writer, reviewer 2/3, Omega recall, HOLD; no publication |

## Audit the implementation

- [Tirion contribution record and corrections](verification.md#what-tirion-wrote)
  identifies actual production changes. Not all code was model-authored.
- [CLI adapter](../src/provider.mjs) isolates environment and tools, restricts
  model output, and uses distinct local profiles. [Pinned model setup](../scripts/model.sh)
  checks executable and model archive hashes.
- [Omega workflow and checkpoints](../src/run.mjs), [real-repair receipts](../src/real-repair.mjs),
  [incident responder](../src/incident.mjs) and [strict release receipt](../scripts/qualify.mjs).
- [CI](../.github/workflows/tests.yml) imports native LCOV from Node 24 and runs
  official SonarQube gate via repository-bound OIDC. No quality-gate rules changed.
- `npm run judge:proof` verifies history and exercises real OS recovery with
  controlled advice, independent from the above live calls. It cannot certify
  a new model's performance or authenticate a historical provider transcript.

Public archives contain bounded decisions and test facts rather than private
prompts, model state or credentials. Links to original workflow attempts make
held and failed outcomes inspectable. Nothing is auto-merged.
