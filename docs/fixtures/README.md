# Historical replay inputs

`shift1-package-lock.json` is the unmodified package lock from the original
overnight watched revision [48c2434](https://github.com/upendra512/NightGuard/blob/48c2434db6eb873e772ffcafb33ebf11b2d9205d/package-lock.json).

- Git blob SHA-1: `220ecdc5a95cc2d38a3272d83e5fb9b865896323`
- SHA-256: `881d027f254d7543b38cec2ae5a94a691b9af3ecf652907160d5ec36a1dc4502`

A historical replay must use its historical lock, not the upgraded live
package lock. The watcher still uses its own current checkout lockfile.
The regression test explicitly requires a historical observation with the
newer lockfile to remain REVIEW.
