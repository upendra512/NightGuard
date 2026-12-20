// Optional local model check, separate from the network-free unit tests.
import { readFileSync } from 'node:fs';
import { reconcileReleases } from '../src/registry.mjs';
import lock from '../docs/fixtures/shift1-package-lock.json' with { type: 'json' };
import { reviewPackages } from '../src/crew.mjs';
import { tirionProvider } from '../src/provider.mjs';

const journal = new URL('../runs/2026-12-18/events.jsonl', import.meta.url);
const observation = readFileSync(journal, 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((row) => row.event === 'observation' && row.mode === 'packages' && row.ok);
const pins = observation.packages.map((p) => p.change);

export async function recheckReleases(model, evidence = lock) {
  const rows = [];
  for (const [source, states, expected] of [
    ['recorded', pins, 'KEEP'],
    ['simulated patch', pins.with(0, 'patch'), 'REVIEW'],
    ['simulated missing data', pins.with(0, 'unknown'), 'REVIEW'],
  ]) {
    const packages = observation.packages.map((p, i) => ({ ...p, change: states[i] }));
    const raw = await reviewPackages(model, states);
    const result = reconcileReleases(raw, packages, evidence);
    rows.push({ source, states, expected, modelDecision: raw.decision, ...result });
  }
  return rows;
}

if (import.meta.main) {
  for (const row of await recheckReleases(tirionProvider())) {
    console.log(JSON.stringify(row));
    if (row.decision !== row.expected || !['KEEP', 'REVIEW'].includes(row.advice))
      process.exitCode = 1;
  }
}
