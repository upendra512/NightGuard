// Optional local model check, separate from the network-free unit tests.
import { readFileSync } from 'node:fs';
import { reviewPackages } from '../src/crew.mjs';
import { tirionProvider } from '../src/provider.mjs';

const journal = new URL('../runs/2026-12-18/events.jsonl', import.meta.url);
const observation = readFileSync(journal, 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((row) => row.event === 'observation' && row.mode === 'packages' && row.ok);
const pins = observation.packages.map((p) => p.change);

export async function recheckReleases(model) {
  const rows = [];
  for (const [source, states, expected] of [
    ['recorded', pins, 'KEEP'],
    ['simulated patch', pins.with(0, 'patch'), 'REVIEW'],
    ['simulated missing data', pins.with(0, 'unknown'), 'REVIEW'],
  ]) {
    const { advice, decision } = await reviewPackages(model, states);
    rows.push({ source, states, expected, advice, decision });
  }
  return rows;
}

if (import.meta.main) {
  for (const row of await recheckReleases(tirionProvider())) {
    console.log(JSON.stringify(row));
    if (row.decision !== row.expected) process.exitCode = 1;
  }
}
