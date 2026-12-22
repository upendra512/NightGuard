# Real repository repair pilot

NightGuard targets the authorized public Bitcoin Optech fork at one immutable
revision. This small, real Python utility incorrectly accepts nonpositive
window and field arguments. The tests require a clear error for all four bad
arguments and byte-identical outputs for four valid inputs. No seeded bug.

## Evidence and decision workflow

1. Fetch exact source and verify SHA-256; execute only the pinned file or a
   validated one-line guard candidate, in a disposable directory with a minimal environment.
2. Establish 4/8 failing-before checks (four regressions, four valid controls).
3. An Omega SDK Tirion triage agent must classify the observed problem as UPGRADE.
4. The separate constrained Tirion writer generates a Python conditional from
   a small syntax grammar; no shell access, repo credential or unrestricted code.
5. Run all 8 checks on the candidate. At most two attempts; retain every
   proposal, including failed checks. The writer may not change the tests.
6. Independent Omega SDK Tirion reviewer assesses the test evidence. Dissent,
   incomplete evidence or unavailable inference holds the candidate.
7. A scoped Omega FileMemoryStore record is persisted and recalled through a
   new store instance. Each stage receipt survives a restart; no model call is
   repeated after a complete stage. Only a verified candidate yields DRAFT.

The draft decision is **not** a production approval. Recheck the target base,
apply only its exact verified candidate and regression tests, and open a draft
on the authorized fork. No upstream PR, auto-merge or new Sonar permissions.
The fork may have no CI/Sonar gate; those must be labeled missing.

## Judge reproduction (no API key)
 
```sh
npm ci --ignore-scripts
npm run judge
```

The deterministic test model verifies mechanics (including retry and restart),
not live model capability. The separate GitHub Actions live pilot uses pinned
Tirion, local Qwen, real Omega SDK and Omega memory. Its logs and receipts will
establish the actual live result. Python 3 is required for these tests.
