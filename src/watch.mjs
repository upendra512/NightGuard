import { setTimeout as delay } from 'node:timers/promises';

export async function watch({
  durationMs,
  intervalMs,
  sweep,
  log,
  clock = () => performance.now(),
  sleep = delay,
}) {
  for (const ms of [durationMs, intervalMs]) {
    if (!Number.isSafeInteger(ms) || ms < 1 || ms > 2147483647)
      throw new RangeError('Invalid duration or interval');
  }
  const start = clock();
  const elapsed = () => Math.floor(clock() - start);
  let attempts = 0;
  let successes = 0;
  let due = 0;
  for (;;) {
    while (elapsed() < due) await sleep(Math.max(1, due - elapsed()));
    const started = elapsed();
    const index = ++attempts;
    await log('sweep-start', { index, elapsedMs: started });
    let ok = false;
    try {
      ok = (await sweep(index)) !== false;
    } catch {
      // Provider and API errors may contain credentials or private paths.
    }
    if (ok) successes++;
    else await log('sweep-error', { index, elapsedMs: elapsed(), reason: 'Check incomplete' });
    await log('sweep-end', { index, ok, elapsedMs: elapsed() });
    if (started >= durationMs) break;
    due = Math.min(started + intervalMs, durationMs);
  }
  return { attempts, successes, elapsedMs: elapsed() };
}
