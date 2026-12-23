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

## Authenticated draft transport

`prepareForkDraft` independently replays the compact live journal against the
exact pinned source, accepts only a DRAFT decision with reviewer KEEP and
memory recall, binds the regression test by SHA-256, and constructs exactly
two file changes for the authorized fork. `publishForkDraft` is a transport
contract: an owner-authorized adapter must read the base, create a new branch
and tree, commit and advance it non-forcibly, verify parent/tree/file hashes,
recheck the base, and open a draft. The transport has no merge, settings or
token-grant operation. Tests cover a moved base, wrong parent, non-draft PR,
tampered regression fixture and HOLD. GitHub Actions is read-only; it cannot
write another repository with NightGuard's repository token. When available,
an existing authorized GitHub connector can execute the replay-verified plan.

## Preserved live evidence

- [First held live attempt](../runs/real-repair-2026-12-22/README.md)
- [Second held live attempt](../runs/real-repair-2026-12-22-followup/README.md)
- [PR #7 quality and compatibility checks](https://github.com/upendra512/NightGuard/pull/7/checks)

The dashboard Repair queue shows all five held attempts rather than disguising
them as successful autonomous repairs. The [fourth attempt](../runs/real-repair-2026-12-22-fourth/README.md) was a reviewer provider failure; the [fifth attempt](../runs/real-repair-2026-12-23-fifth/README.md) resolved that failure but the reviewer returned REVIEW. No target PR was opened.


### Separate review model

Three 1.5B-reviewer attempts rejected the otherwise passing candidate. Do not
change the approval condition. The stronger pilot uses the official
[Qwen2.5-Coder-7B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF)
Apache-2.0 model, separate Tirion configuration and loopback server, pinned
model-part hashes. Triage/writing still use the original 1.5B model. No paid
API or credentials are used. [Third HOLD and passing quality gate](../runs/real-repair-2026-12-22-third/README.md).

## Recovery reliability follow-up (December 23)

The five external-fork holds remain unchanged. A separate real bug in NightGuard's
own workflow caused repeated completed test checks on restart. Two bounded live
Tirion writers failed the actual SIGKILL probe; an operator applied the
independently tested correction. [Recovery proof and provenance](../runs/checkpoint-repair-2026-12-23-operator/README.md).
The original pilot is now manual only on the pinned baseline; the repaired
product has a reproducible regression test, not a claim of successful live autonomous publication.

## Repair-publication restart

On the isolated draft-recovery branch, the publication adapter now distinguishes
an absent ref from an existing verified candidate and reconciles an existing
open draft. Adapters need exact `readBranch` and complete `findDrafts`
operations. See [the recovery protocol and two held live proposals](draft-publication-recovery.md).
The operator-authored correction is not model authorization to publish the
earlier external-fork repair. No additional target repo access is required.
