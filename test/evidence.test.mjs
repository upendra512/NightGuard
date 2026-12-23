import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit } from '../src/evidence.mjs';
import { coverage } from '../src/coverage.mjs';

const revision = 'a'.repeat(40);
const minute = 60000;

// Synthetic times deliberately start at the Unix epoch. These are tests only.
function journal(mode, from, length) {
  const record = (event, index, extra = {}) => ({
    mode,
    revision,
    event,
    elapsedMs: index * 10 * minute,
    time: new Date((from + index * 10) * minute).toISOString(),
    ...extra,
  });
  const count = length / 10 + 1;
  const observations = Array.from({ length: count }, (_, i) =>
    record('observation', i, { index: i + 1, ok: true, decision: 'REVIEW' }),
  );
  return [
    record('start', 0, { durationMs: length * minute, intervalMs: 10 * minute }),
    ...observations,
    record('finish', count - 1, { attempts: count, successes: count }),
  ];
}
function fixture(from = 60) {
  return {
    ci: journal('ci', 0, 90),
    packages: journal('packages', 1, 50),
    full: journal('full', from, 320),
  };
}

test('overlap is counted once and a handoff gap cannot be hidden by adding durations', () => {
  const ok = audit(fixture(), revision);
  assert.equal(ok.complete, true);
  assert.equal(ok.totalMs, 380 * minute);
  assert.equal(ok.totalMs, ok.longestMs);
  const gap = audit(fixture(91), revision);
  assert.equal(gap.gaps, 1);
  assert.equal(gap.complete, false);
  assert.equal(gap.longestMs, 320 * minute);
  assert.equal(audit(fixture(30), revision).complete, false);
});

test('timing evidence rejects truncated, retimed or mixed-commit observations', () => {
  for (const alter of [
    (f) => f.ci.pop(),
    (f) => (f.full[3].revision = 'b'.repeat(40)),
    (f) => (f.full[2].elapsedMs += minute),
    (f) => (f.ci[1].index = 2),
    (f) => f.packages.at(-1).successes++,
    (f) => (f.packages[0].time = 'bad'),
  ]) {
    const f = fixture();
    alter(f);
    assert.throws(() => audit(f, revision));
  }
});

test('a long interval with only errors is visible even within an active job', () => {
  const f = fixture();
  f.full[3].ok = false;
  f.full[4].ok = false;
  f.full.at(-1).successes -= 2;
  const result = audit(f, revision);
  assert.equal(result.largestGapMs, 30 * minute);
  assert.equal(result.complete, false);
});

test('merge out of order, nested and touching windows without mutating them', () => {
  const windows = [
    { start: 10, end: 20 },
    { start: 2, end: 10 },
    { start: 5, end: 7 },
    { start: 30, end: 31 },
  ];
  const original = structuredClone(windows);
  assert.deepEqual(coverage(windows), { longestMs: 18, totalMs: 19, gaps: 1 });
  assert.deepEqual(windows, original);
  for (const invalid of [[], [{ start: 1, end: 1 }], [{ start: NaN, end: 3 }]])
    assert.throws(() => coverage(invalid));
});

test('the complete historical archive matches its manifest and measured timing', async () => {
  const { execFileSync } = await import('node:child_process');
  const output = execFileSync(process.execPath, ['scripts/audit.mjs'], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(output).filesVerified, 8);
});

test('the second shift retains its independent timing and reconciled advice', async () => {
  const { execFileSync } = await import('node:child_process');
  const output = execFileSync(process.execPath, ['scripts/audit.mjs'], { encoding: 'utf8' });
  const { secondShift } = JSON.parse(output);
  assert.equal(secondShift.filesVerified, 5);
  assert.equal(secondShift.longestMs, 22934494);
  assert.equal(secondShift.totalMs, secondShift.longestMs);
  assert.equal(secondShift.gaps, 0);
  assert.equal(secondShift.observations, 52);
  assert.equal(secondShift.reconciledBuilds, 45);
  assert.equal(secondShift.allCurrentScans, 41);
});

test('the evidence command verifies supplemental archives and retains both failed pilots', async () => {
  const {execFileSync}=await import('node:child_process');
  const {archiveFilesVerified,competitivePilots,liveArena,baselineSmoke,hardenedRecovery,incidentTriage,releaseProof,releaseAttempt,contextPilot,contextPanel,draftPublication,postmergeProof,txRepairProof,workerHeldProof}=JSON.parse(execFileSync(process.execPath,['scripts/audit.mjs'],{encoding:'utf8'}));
  // Historical 52 supplemental files and 12 new arena/smoke/integrity files.
  assert.equal(archiveFilesVerified,121);
  assert.equal(workerHeldProof.after,2);
  assert.deepEqual(workerHeldProof.failure,{workers:[7,0,0],status:7,completed:1});
  assert.deepEqual(postmergeProof,{sha:'98ba219b9d66ca34a98be7fc781ee696ccbca1d3',ready:true,wrongSha:'HOLD',automatic:['REVIEW','REVIEW'],fresh:['KEEP','KEEP']});
  assert.deepEqual(txRepairProof,{initial:'HOLD',before:3,after:8,candidateHash:'e801aad3b7714bcd28ddd48982a99e72ce6e015c0aa14959c9ca12ce1f674d6c',firstReview:[1,1],published:false,second:{verdict:'HOLD',expected:[1,3,0,1,2,2],predicted:[0,0,0,0,0,0],matched:1,total:6,publicationAuthorized:false}});
  assert.equal(draftPublication.first.verdict,'HOLD');
  assert.equal(draftPublication.retry.verdict,'HOLD');
  assert.deepEqual(draftPublication.operator,{passed:3,total:3,duplicateCompletedMutations:0,provenance:'OPERATOR'});
  assert.deepEqual(contextPanel,{verdict:"HOLD",writerMatched:false,matched:2,total:3,recalled:true,publicationAuthorized:false});
  assert.deepEqual(contextPilot,{verdict:"HOLD",triage:"REVIEW",falseClearsBefore:22,variants:7,run:51354873294});
  assert.deepEqual(releaseAttempt,{initial:'HOLD',corrected:'READY',sha:'4ae001fbfba8c9384c69c8ff13e707d4fc0125b2',observations:2});
  assert.equal(releaseProof.ready,true);
  assert.equal(releaseProof.wrongSha,'HOLD');
  assert.equal(releaseProof.independentlyMatched,true);
  assert.equal(releaseProof.recalled,true);
  assert.deepEqual(incidentTriage,{stable:3,matched:1,reviewed:2,total:3,recalled:true});
  assert.deepEqual(liveArena,{complete:true,verdict:'HOLD',matched:2,total:3,recalled:true});
  assert.deepEqual(baselineSmoke.decisions,['REVIEW','KEEP']);
  assert.equal(hardenedRecovery.totalChecks,2);
  const held=readFileSync('runs/real-repair-2026-12-22/attempt1.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert.equal(held.find(r=>r.stage==='before').rows.filter(r=>r.pass).length,4);
  assert.equal(held.find(r=>r.stage==='after').rows.filter(r=>r.pass).length,8);
  assert.equal(held.find(r=>r.stage==='review').review,'REVIEW');
  assert.equal(held.at(-1).result.verdict,'HOLD');
  const second=readFileSync('runs/real-repair-2026-12-22-followup/attempt2.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert.equal(second.find(r=>r.stage==='after').passing.filter(Boolean).length,8);
  assert.equal(second.find(r=>r.stage==='review').code,1);
  assert.equal(second.at(-1).draft,false);
  const third=readFileSync('runs/real-repair-2026-12-22-third/attempt3.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(third.find(r=>r.stage==='after').passing,second.find(r=>r.stage==='after').passing);
  assert.equal(third.find(r=>r.stage==='review').code,1);
  assert.equal(third.at(-1).draft,false);
  const fourth=readFileSync('runs/real-repair-2026-12-22-fourth/attempt4.jsonl','utf8').trim().split('\n').map(JSON.parse);
  assert.equal(fourth.find(r=>r.stage==='review').code,3);
  assert.equal(fourth.at(-1).draft,false);
  assert.deepEqual(competitivePilots.map(a=>a.passed),[false,false,true]);
  assert.deepEqual(competitivePilots[2].guards,{belowMinimum:true,ambiguousBlocked:true,unchanged:true});
});
