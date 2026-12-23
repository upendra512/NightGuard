# Pinned public-fork source for offline regression tests

`moving-average.py` is the unmodified MIT-licensed source from the authorized
[Bitcoin Optech fork](https://github.com/upendra512/bitcoinops.github.io/blob/7608647caa25675c56859439098c1f1eb9095e37/_contrib/stats/moving-average.py).
Original license: [MIT](https://github.com/upendra512/bitcoinops.github.io/blob/7608647caa25675c56859439098c1f1eb9095e37/LICENSE.txt).
SHA-256: `fe848a8719b185a50575b986d94ebcd9dd7dcad8331b79beabfa972023018af5`.

The four boundary checks reproduce a defect discovered by inspecting this source;
this is not a seeded failure or a claim that an upstream issue was filed.
Live workflow fetches the pinned public source, validates its hash and does not
install or run the rest of the target repository.
