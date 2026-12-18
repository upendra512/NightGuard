// Verify the archived shift in place. No network calls or writes.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { audit } from '../src/evidence.mjs';

const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root));
const checks = read('docs/evidence.sha256').toString().trim().split('\n');
assert.equal(checks.length, 8);
for (const entry of checks) {
  const [hash, file] = entry.split('  ');
  assert.equal(createHash('sha256').update(read(file)).digest('hex'), hash, file);
}
const folder = 'runs/2026-12-18/';
const rows = read(folder + 'events.jsonl')
  .toString()
  .trim()
  .split('\n')
  .map(JSON.parse);
const revision = '48c2434db6eb873e772ffcafb33ebf11b2d9205d';
const { observations, ...timing } = audit(
  Object.groupBy(rows, (r) => r.mode),
  revision,
);
assert.deepEqual(timing, JSON.parse(read(folder + 'timing.json')));
assert.equal(timing.complete, true);
assert.equal(observations.length, 52);
assert.ok(observations.every((r) => r.ok && r.sha === revision && r.decision === 'REVIEW'));
const missing = observations.filter((r) => r.gate === 'MISSING').length;
const scans = observations.filter((r) => r.packages);
assert.equal(missing, 45);
assert.equal(scans.length, 41);
assert.ok(
  scans.every(
    (r) =>
      r.packages.length === 4 &&
      r.packages.every((p) => p.current === p.latest && p.change === 'current'),
  ),
);
console.log(
  JSON.stringify(
    {
      filesVerified: checks.length,
      events: rows.length,
      observations: observations.length,
      missingGates: missing,
      allCurrentScans: scans.length,
      ...timing,
    },
    null,
    2,
  ),
);
