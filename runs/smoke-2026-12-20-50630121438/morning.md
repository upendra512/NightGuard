# NightGuard · Overnight report

2 checks · 2 flagged for review. A maintainer should inspect the flagged checks.

## Morning handover

- **Builds** · 2 of 2 have passing CI and a matching Sonar analysis. Latest gate **PASS**.
  The official Sonar app confirmed 2 observations after the CI reviewer requested review.
- **Dependencies** · All four pins were current in 0 of 2 scans. The model flagged 0 of those scans. Lockfile checks resolved 0.

## Review groups

Repeated reasons are counted by commit. Each observation keeps its original decision.

| Commit | Reason | Count | First seen UTC | Last seen UTC |
| --- | --- | ---: | --- | --- |
| 61adbf307159 | new releases | 2 | 2026-12-20T13:19:04.318Z | 2026-12-20T13:20:17.066Z |

## Observations

| Time UTC | Scope | Commit | CI | Sonar | Node pin | Package updates | Advice | Decision | Reason |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-20T13:19:04.318Z | full | 61adbf30 | success | PASS | SKIP | 3 | REVIEW / REVIEW | REVIEW | new releases |
| 2026-12-20T13:20:17.066Z | full | 61adbf30 | success | PASS | SKIP | 3 | REVIEW / REVIEW | REVIEW | new releases |

## Last dependency scan

| Package | Installed pin | Registry latest | Change |
| --- | --- | --- | --- |
| @future-agi/omega-core | 1.8.1 | 1.8.3 | patch |
| @future-agi/omega-sdk | 1.8.1 | 1.8.3 | patch |
| @future-agi/omega-memory | 1.8.1 | 1.8.3 | patch |
| semver | 7.8.6 | 7.8.6 | current |

A dash means the check was outside this sweep or unavailable. KEEP covers only the checks listed for that sweep.

Changes are only proposed. NightGuard never edits the checkout or merges a change.
