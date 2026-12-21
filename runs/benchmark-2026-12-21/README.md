# Controlled fault benchmark · 21 December 2026

Run `npm run benchmark` on Node 22.18.0+ after installing the locked dependencies.
The captured JSON records 14 out of 14 expected dispositions, model-call counts
and local elapsed milliseconds. All inference responses are controlled fixtures,
not measured Tirion accuracy or service availability. Omega executes the actual
agent workflows and NightGuard applies the production policy. The repair cases
use isolated temporary files; the test checks that input bytes are unchanged.
The historical overnight journals are not part of this benchmark.
