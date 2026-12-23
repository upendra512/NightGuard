// Verify the archived shift in place. No network calls or writes.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { audit } from '../src/evidence.mjs';
import { auditPilot, verifyManifest } from '../src/receipt-audit.mjs';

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
// Audit the second shift independently. A final KEEP must retain the raw dissent.
const second = 'runs/2026-12-19-50315216246/';
const files = ['README.md', 'events.jsonl', 'morning.md', 'timing.json', 'sources.json'];
const manifest = files.map((file) => {
  const digest = createHash('sha256').update(read(second + file)).digest('hex');
  return digest + '  ' + file;
});
assert.equal(read(second + 'SHA256SUMS').toString(), manifest.join('\n') + '\n');
const events = read(second + 'events.jsonl').toString().trim().split('\n').map(JSON.parse);
const watched = 'ebc220627003992d89dbb86e719845c3f341e5fd';
const { observations: results, ...windowStats } = audit(
  Object.groupBy(events, (event) => event.mode),
  watched,
);
assert.deepEqual(windowStats, JSON.parse(read(second + 'timing.json')));
assert.equal(windowStats.complete, true);
assert.equal(events.length, 162);
assert.equal(results.length, 52);
for (const row of results) {
  assert.ok(row.ok && !row.incomplete && row.sha === watched && row.decision === 'KEEP');
  if (row.mode === 'full') assert.equal(row.pin, 'SKIP');
}
const builds = results.filter((row) => row.mode !== 'packages');
assert.equal(builds.length, 45);
for (const row of builds) {
  assert.equal(row.advice.split(' / ')[0], 'REVIEW');
  assert.equal(row.ciReconciled, true);
  assert.equal(row.changed, false);
  assert.equal(row.ci, 'success');
  assert.equal(row.gate, 'PASS');
  assert.equal(row.analyzed, watched);
  assert.equal(row.analysisId, 'cd05621c-fc73-48c3-96d6-b1ce316b650c');
}
const releases = results.filter((row) => row.mode !== 'ci');
assert.equal(releases.length, 41);
for (const row of releases) {
  assert.equal(row.advice.split(' / ').at(-1), 'KEEP');
  assert.ok(!row.releaseReconciled);
  assert.equal(row.updates, 0);
  assert.equal(row.packages.length, 4);
  assert.ok(row.packages.every((p) => p.current === p.latest && p.change === 'current'));
}
const secondShift = {
  filesVerified: files.length,
  events: events.length,
  observations: results.length,
  reconciledBuilds: builds.length,
  allCurrentScans: releases.length,
  ...windowStats,
};
const additionalArchives = {
  'repair-arena-2026-12-23-local': ['README.md','matrix.json','execution.json'],
  'real-repair-2026-12-22': ['README.md','attempt1.jsonl','sonar-first.json'],
  'real-repair-2026-12-22-followup': ['README.md','attempt2.jsonl'],
  'real-repair-2026-12-22-third': ['README.md','attempt3.jsonl','sonar-green.json'],
  'real-repair-2026-12-22-fourth': ['README.md','attempt4.jsonl','sonar-green.json'],
  'real-repair-2026-12-23-fifth': ['README.md','attempt5.jsonl','sonar-green.json'],
  'checkpoint-repair-2026-12-23-first': ['README.md','events.jsonl','sonar.json'],
  'checkpoint-repair-2026-12-23-second': ['README.md','events.jsonl','sonar.json'],
  'checkpoint-repair-2026-12-23-operator': ['README.md','probe.json'],
  'final-day-2026-12-23': ['README.md','main-gate.json'],
  'benchmark-2026-12-21': ['README.md','controlled.json'],
  'repair-2026-12-21': ['README.md','draft.jsonl','sources.json','candidate.jsonl'],
  'smoke-2026-12-20-50604695311': ['README.md','events.jsonl'],
  'smoke-2026-12-20-50605684409': ['events.jsonl','morning.md','README.md'],
  'smoke-2026-12-20-50630121438': ['README.md','events.jsonl','morning.md'],
  'smoke-2026-12-21-50869531626': ['README.md','events.jsonl','morning.md','sources.json'],
  'competitive-2026-12-22': ['README.md','attempt1.jsonl','attempt2.jsonl','local-test-summary.txt','public-api.json','sonar-pr.json'],
  'competitive-followup-2026-12-22': ['README.md','attempt3.jsonl'],
  'competitive-sonar-2026-12-22': ['README.md','gate-failure.json'],
};
const archiveFilesVerified = Object.entries(additionalArchives).reduce((count,[dir,files]) =>
  count + verifyManifest(read,'runs/'+dir,files),0);
const attempts = ['attempt1.jsonl','attempt2.jsonl'].map(file =>
  auditPilot(read('runs/competitive-2026-12-22/'+file).toString()));
attempts.push(auditPilot(read('runs/competitive-followup-2026-12-22/attempt3.jsonl').toString(),true));
assert.deepEqual(attempts.map(a=>a.passed),[false,false,true]);

console.log(
  JSON.stringify(
    {
      filesVerified: checks.length,
      events: rows.length,
      observations: observations.length,
      missingGates: missing,
      allCurrentScans: scans.length,
      ...timing,
      secondShift,
      archiveFilesVerified,
      competitivePilots: attempts,
    },
    null,
    2,
  ),
);
