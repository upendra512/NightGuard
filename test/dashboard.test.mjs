import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseJournal, summarize } from '../dashboard/data.mjs';
import { reviewHandover } from '../src/crew.mjs';

const original = parseJournal(readFileSync('runs/2026-12-18/events.jsonl', 'utf8'));
const complete = parseJournal(readFileSync('runs/2026-12-19-50315216246/events.jsonl', 'utf8'));
const early = parseJournal(readFileSync('docs/studio/parallel.jsonl', 'utf8'));

test('keep every original warning even when the observation succeeded', () => {
  assert.deepEqual(summarize(original), {
    observations: 52,
    kept: 0,
    reviews: 52,
    incomplete: 0,
    confirmed: 0,
  });
  assert.equal(original.filter((x) => x.gate === 'MISSING').length, 45);
  assert.equal(original.filter((x) => x.packages && x.advice.endsWith('REVIEW')).length, 41);
});
test('partial journal has only the two completed jobs and preserves dissent', () => {
  assert.deepEqual(summarize(early), {
    observations: 18,
    kept: 18,
    reviews: 0,
    incomplete: 0,
    confirmed: 11,
  });
  assert.equal(
    early.filter(
      (x) =>
        x.mode === 'ci' && x.advice === 'REVIEW' && x.gate === 'PASS' && x.analyzed === x.revision,
    ).length,
    11,
  );
  assert.equal(
    early.filter((x) => x.mode === 'packages' && x.advice === 'KEEP' && x.updates === 0).length,
    7,
  );
});
test('complete second journal retains all 52 decisions and the original partial sample', () => {
  assert.deepEqual(summarize(complete), {
    observations: 52,
    kept: 52,
    reviews: 0,
    incomplete: 0,
    confirmed: 45,
  });
  assert.deepEqual(complete.filter((row) => row.mode !== 'full'), early);
  assert.equal(complete.filter((row) => row.mode === 'full').length, 34);
  assert.equal(complete.filter((row) => row.mode !== 'ci' && row.advice.endsWith('KEEP')).length, 41);
});
test('unavailable observations take precedence over a clear label', () => {
  assert.deepEqual(
    summarize([
      { decision: 'KEEP', ok: false },
      { decision: 'KEEP', ok: true, incomplete: true },
    ]),
    { observations: 2, kept: 0, reviews: 2, incomplete: 2, confirmed: 0 },
  );
});
for (const [name, rows] of Object.entries({
  duplicate: [early[0], early[0]],
  mixed: [early[0], original[1]],
  empty: [],
  malformed: [{ ...early[0], time: 'yesterday' }],
  unknown: [{ ...early[0], mode: 'other' }],
})) {
  test('journal import refuses ' + name, () =>
    assert.throws(() => parseJournal(rows.map((x) => JSON.stringify(x)).join('\n'))),
  );
}
for (const answer of ['KEEP', 'REVIEW', 'invented', null]) {
  test('handover cannot clear findings with advice ' + answer, async () => {
    const model = {
      id: 'unit',
      supports: ['text'],
      async generate({ messages }) {
        assert.ok(messages.at(-1).content.includes('Unresolved: 52'));
        if (answer === null) throw new Error('offline');
        return { content: answer };
      },
    };
    const result = await reviewHandover(model, summarize(original));
    assert.equal(result.decision, 'REVIEW');
    assert.equal(
      result.advice,
      answer === null ? 'UNAVAILABLE' : answer === 'invented' ? 'INVALID' : answer,
    );
  });
}
test('reject injected handover counts before inference', () => {
  assert.throws(() => reviewHandover(null, { ...summarize(early), reviews: 'no' }), TypeError);
});

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const studio = (name) => readFileSync('docs/studio/' + name, 'utf8');
const traces = (name) =>
  studio(name + '.jsonl')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
const hash = (text) => createHash('sha256').update(text).digest('hex');

test('published traces match the manifest and both opinions reference their journal', () => {
  const manifest = studio('SHA256SUMS').trim().split('\n');
  assert.equal(manifest.length, 6);
  for (const line of manifest) {
    const [digest, file] = line.split('  ');
    assert.match(file, /^[a-z]+\.jsonl$/);
    assert.equal(hash(studio(file)), digest);
  }
  const reports = traces('handover');
  for (const raw of [
    studio('parallel.jsonl'),
    readFileSync('runs/2026-12-18/events.jsonl', 'utf8'),
  ]) {
    const report = reports.find((r) => r.journal === hash(raw));
    assert.deepEqual(report.counts, summarize(parseJournal(raw)));
    assert.equal(report.advice, 'REVIEW');
  }
});
test('retain two held attempts and verify both successful live recoveries', () => {
  assert.equal(traces('failed').at(-1).phase, 'failed');
  assert.equal(traces('blocked').at(-1).verdict, 'BLOCK');
  for (const name of ['writer', 'repeat']) {
    const rows = traces(name);
    assert.deepEqual(
      rows
        .filter((r) => ['SIGKILL', 'restored', 'resume', 'result', 'verified'].includes(r.event))
        .map((r) => r.event),
      ['SIGKILL', 'restored', 'resume', 'result', 'verified'],
    );
    assert.equal(rows.at(-2).calls, 1);
    assert.equal(rows.at(-2).proposed, '22.18.0');
    assert.equal(rows.at(-1).unchanged, true);
    assert.equal(hash(rows.at(-1).patch), rows.find((r) => r.event === 'draft').patchHash);
  }
});
test('offline dashboard bundles the exact original journal and emits no remote assets', () => {
  const html = execFileSync(process.execPath, ['scripts/dashboard.mjs'], { encoding: 'utf8' });
  assert.ok(html.includes(JSON.stringify(readFileSync('runs/2026-12-18/events.jsonl', 'utf8'))));
  assert.ok(html.includes(JSON.stringify(readFileSync('runs/2026-12-19-50315216246/events.jsonl', 'utf8'))));
  assert.ok(html.includes('Complete · 6h 22m 14s · no gaps'));
  assert.ok(!html.includes('Combined job excluded'));
  assert.doesNotMatch(html, /<script src|<link |<iframe |\/\*DATA\*\//i);
  assert.ok(html.includes('Content-Security-Policy'));
});

test('only the exact generated script and stylesheet are allowed offline', () => {
  const html = execFileSync(process.execPath, ['scripts/dashboard.mjs'], { encoding: 'utf8' });
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const script = html.split('<script>')[1].split('</script>')[0];
  const style = html.split('<style>')[1].split('</style>')[0];
  const sourceHash = (text) => createHash('sha256').update(text).digest('base64');
  assert.equal(
    policy,
    "default-src 'none'; script-src 'sha256-" +
      sourceHash(script) +
      "'; style-src 'sha256-" +
      sourceHash(style) +
      "'; base-uri 'none'; form-action 'none'",
  );
  assert.ok(!policy.includes(sourceHash(script + ' ')));
  assert.ok(script.includes('const data='));
});

import { attention } from '../dashboard/data.mjs';
test('attention grouping keeps raw rows and prioritizes incomplete observations',()=>{
  const rows=[{...original[0],reason:'one',ok:true},{...original[1],reason:'one',ok:true},
    {...original[2],reason:'two',ok:false},{...complete[0],decision:'KEEP'}];
  const snapshot=JSON.stringify(rows);
  const grouped=attention(rows);
  assert.equal(grouped[0].reason,'two');
  assert.equal(grouped[0].incomplete,1);
  assert.equal(grouped[1].count,2);
  assert.equal(JSON.stringify(rows),snapshot);
});
