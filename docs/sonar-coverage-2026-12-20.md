# SonarQube coverage — 20 December 2026

[PR #3](https://github.com/upendra512/NightGuard/pull/3) replaces automatic
analysis with CI analysis. The SonarQube organization has one imported
project (NightGuard) and retains its free plan and existing app permissions.
The organization-level GitHub Actions secretless switch was enabled after
confirmation; automatic analysis was disabled for the NightGuard project.
The workflow uses the official auth action with an ephemeral project-scoped
token and no long-lived secret. The verify matrix runs without OIDC permissions.
Only the scanner job has `id-token: write` and it runs only on main pushes
or same-repository pull requests.

[PR CI](https://github.com/upendra512/NightGuard/actions/runs/50629651284)
and [merged main CI](https://github.com/upendra512/NightGuard/actions/runs/50629830242)
both passed. The scanner logs explicitly show the JavaScript coverage sensor
reading coverage/lcov.info. No unresolved LCOV paths were reported.
Sonar uses its own executable-line and condition denominator.

## First CI-based main scan

Revision: [61adbf3](https://github.com/upendra512/NightGuard/commit/61adbf3071599a959af6cfa0dfc18ffd2a87d4e6).
Analysis ID: 9581e7c2-0269-4902-a491-749fba692511.
[Official GitHub check](https://github.com/upendra512/NightGuard/runs/156226419976).
The two runtime jobs passed; scanner passed with LCOV artifact 17366629809.
`npm run gate` confirmed a stable matching commit and PASS at 13:16:32 UTC
(18:46:32 IST).

| Measure | Result |
| --- | ---: |
| Sonar overall coverage | 89.0% |
| Sonar new-code coverage | 88.6% |
| Sonar line coverage | 87.2% |
| Sonar branch coverage | 94.5% |
| Sonar bugs / vulnerabilities / code smells / hotspots | 0 / 0 / 0 / 0 |
| Duplication | 0.0% |
| Node native line / branch / function | 87.16% / 94.50% / 98.08% |

The original pre-import gate result remains valid for its own revision.
No scoring rule was disabled and no test or journal was rewritten.
PR analysis reported an architecture sensor warning and no new
JavaScript lines; the full main scan succeeded. Native and Sonar percentages
are distinct metrics, not interchangeable.

## Post-switch watcher validation

[Short smoke](../runs/smoke-2026-12-20-50630121438/README.md):
both observations succeeded and independently matched passing CI and the
official Sonar check for the same SHA and CI-based analysis ID. Both final
decisions retained legitimate release alerts because the registry returned
three new Omega 1.8.3 patch releases. No rule was weakened and the tested
1.8.1 pin was not auto-upgraded. This is a short live check, not a third
overnight run.
