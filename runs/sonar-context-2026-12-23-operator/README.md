# Independently verified operator correction

The unchanged source at [77c1395](https://github.com/upendra512/NightGuard/blob/77c1395a04ca02df78d1f3e1a667f24f5af1594b/src/github.mjs) (SHA-256 `f717475304e3c937e386113abc447615bd57a9489b7321d7a95178af274dd912`) accepted 22 ambiguous official-check identities in 54 controlled API tests. The [initial Tirion triage](../sonar-context-2026-12-23-first/README.md) returned REVIEW/HOLD; the operator applied the only expression of seven independently tested variants with zero false clears. Code SHA-256 `bc3ac301b32d33d0ee1231a4c39c8b91d6f4a7fcd216b369c910c06d9639d120` on [29b035f](https://github.com/upendra512/NightGuard/commit/29b035fcb572181c91ff33c7401ba4d0d881f6ab). The strict main qualifier separately rejects duplicate project/branch fields.

The actual offline replay reports 54/54 for current production, 32/54 before, 6 incomplete variants rejected, real SIGKILL with 2 total completed stages and recalled Omega memory, prior READY and wrong-SHA HOLD, two uninterrupted 52-observation shifts. It uses controlled API and model replies, not live inference. The local full suite passed 281/281; [PR CI run](https://github.com/upendra512/NightGuard/actions/runs/51356019256) had 281/281 on both Node versions. This is not a closure of an open Sonar issue, a simulated overnight run, a production merge or a retrospective reversal of the triage HOLD.

[Finite case matrix](matrix.json) · [Actual replay](judge-proof.json) · [Local coverage summary](local-tests.txt) · [Hashes](SHA256SUMS).

The initial [official PR scan](https://github.com/upendra512/NightGuard/runs/158665429874)
failed because new-code duplication was 4.1%, over the unchanged 3% threshold.
Coverage 87.3%, zero open new issues/hotspots. [Failure provenance](sonar-failure.json).
The duplicated pilot/panel lifecycle was subsequently factored into a shared
append-only helper with independent tests. The failed scan is not discarded and
no gate condition, quality profile or exclusion was weakened.
