import test from 'node:test';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupReviews } from '../src/reviews.mjs';
import { summary } from '../src/summary.mjs';

const sha = 'a'.repeat(40);
const issue = { sha, decision: 'REVIEW', reason: 'Sonar MISSING' };

test('group only repeated reviews of the same reason on the exact commit', () => {
  const a = { ...issue, time: '2026-12-17T20:00:00Z' };
  const b = { ...issue, time: '2026-12-17T20:20:00Z' };
  const revision = sha.slice(0, -1) + 'b';
  const rows = [
    a,
    { ...a, decision: 'KEEP' },
    { ...a, sha: revision },
    { ...a, reason: 'Sonar FAIL' },
    b,
  ];
  const copy = structuredClone(rows);
  assert.deepEqual(groupReviews(rows), [
    { sha, reason: a.reason, count: 2, first: a.time, last: b.time },
    { sha: revision, reason: a.reason, count: 1, first: a.time, last: a.time },
    { sha, reason: 'Sonar FAIL', count: 1, first: a.time, last: a.time },
  ]);
  assert.deepEqual(rows, copy);
  assert.deepEqual(groupReviews([]), []);
});

test('summarize the published shift without dropping a single observation', () => {
  const rows = readFileSync('runs/2026-12-18/events.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((row) => row.event === 'observation');
  const groups = groupReviews(rows);
  assert.deepEqual(
    groups.map((g) => [g.reason, g.count]),
    [
      ['Sonar MISSING', 45],
      ['reviewer flagged', 7],
    ],
  );
  const report = summary(rows);
  assert.match(report, /52 checks · 52 flagged/);
  assert.match(report, /Sonar MISSING \| 45 \|/);
  assert.match(report, /reviewer flagged \| 7 \|/);
  assert.equal(report.split('## Observations')[1].match(/\| REVIEW \| [^|]+ \|$/gm).length, 52);
});

test('a clean run needs no review table and never inherits stale warnings', () => {
  const report = summary([
    { ...issue, time: '2026-12-18T00:00:00Z', decision: 'KEEP', reason: 'checks clear' },
  ]);
  assert.doesNotMatch(report, /Review groups/);
  assert.match(report, /1 check · 0 flagged/);
});

test('a check with no known revision cannot be counted against a verified commit', () => {
  const rows = [
    { ...issue, time: '2026-12-18T01:00:00Z' },
    { ...issue, sha: undefined, time: '2026-12-18T01:10:00Z' },
  ];
  const reviews = groupReviews(rows);
  assert.deepEqual(
    reviews.map((r) => r.count),
    [1, 1],
  );
  assert.equal(reviews[1].sha, undefined);
});

test('render the entire journal from the CLI without editing it', () => {
  const journal = 'runs/2026-12-18/events.jsonl';
  const original = readFileSync(journal);
  const output = execFileSync(process.execPath, ['scripts/brief.mjs', journal], {
    encoding: 'utf8',
  });
  assert.match(output, /## Review groups/);
  assert.match(output, /## Observations/);
  assert.deepEqual(readFileSync(journal), original);
});

test('stdin renders a new journal and untrusted path arguments cannot read files', () => {
  const input = readFileSync('runs/2026-12-18/events.jsonl');
  const report = execFileSync(process.execPath, ['scripts/brief.mjs', '-'], {
    input,
    encoding: 'utf8',
  });
  assert.match(report, /52 checks · 52 flagged/);
  for (const path of ['../events.jsonl', 'package.json', '/tmp/events.jsonl']) {
    assert.throws(
      () => execFileSync(process.execPath, ['scripts/brief.mjs', path], { stdio: 'pipe' }),
      { status: 1 },
    );
  }
});

test('the configured Git binary checks the archived proposal without editing the example', async () => {
  const { git } = await import('../src/git.mjs');
  const { resolve } = await import('node:path');
  const file = 'examples/legacy/.nvmrc';
  const before = readFileSync(file);
  git(['apply', '--check', resolve('runs/recovery/repair.patch')], 'examples/legacy');
  assert.deepEqual(readFileSync(file), before);
});

test('the handover counts overlapping warnings from raw advice without rewriting history', () => {
  const rows = readFileSync('runs/2026-12-18/events.jsonl', 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((r) => r.event === 'observation');
  const output = summary(rows);
  assert.match(output, /0 of 45 have passing CI/);
  assert.match(output, /current in 41 of 41 scans/);
  assert.match(output, /model flagged 41 of those scans/);
  assert.match(output, /resolved 0\./);
  assert.match(output, /npm run gate/);
});

test('the public live observations retain model dissent and independently verified decisions', () => {
  const rows = readFileSync('docs/checks/live.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
  const report = summary(rows);
  assert.match(report, /2 checks · 0 flagged/);
  assert.match(report, /2 of 2 have passing CI/);
  assert.match(report, /official Sonar app confirmed 2/);
  assert.match(report, /REVIEW \/ KEEP \| KEEP/);
  assert.match(report, /model flagged 0 of those scans/);
  assert.doesNotMatch(report, /Review groups/);
});

test('the handover does not count missing revisions or moved branches as verified', () => {
  const row = {
    time: '2026-12-18T00:00:00Z',
    ci: 'success',
    gate: 'PASS',
    analysisId: 'analysis',
    changed: false,
    decision: 'REVIEW',
  };
  const report = summary([
    row,
    { ...row, sha, analyzed: sha, changed: true },
    { ...row, sha, analyzed: sha, gate: 'FAIL', pin: 'PROPOSE', ok: false },
  ]);
  assert.match(report, /0 of 3 have passing CI/);
  assert.match(report, /Open the failing analysis/);
  assert.match(report, /Incomplete checks/);
  assert.match(report, /Inspect the proposed one-line diff/);
});

test('count resolved model flags separately from outstanding package changes', () => {
  const packages = Array.from({ length: 4 }, () => ({ change: 'current' }));
  const row = { time: '2026-12-18T00:00:00Z', packages, advice: 'KEEP / REVIEW' };
  const report = summary([
    { ...row, releaseReconciled: true, decision: 'KEEP' },
    { ...row, packages: packages.with(1, { change: 'patch' }), decision: 'REVIEW' },
  ]);
  assert.match(report, /current in 1 of 2 scans/);
  assert.match(report, /flagged 1 of those scans/);
  assert.match(report, /resolved 1\./);
});
