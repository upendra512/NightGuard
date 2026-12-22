import assert from 'node:assert/strict';
import { applyGuard, exercise, TARGET, guardPattern } from './real-repair.mjs';
import { digest } from './repair.mjs';

function current(rows, stage) {
  const matches=rows.filter(r=>r.stage===stage);
  assert.equal(matches.length,1,'Expected one '+stage+' record');
  return matches[0];
}

// Audit a successful live log independently of the model and replay actual samples.
// HOLD logs remain preserved separately and are never counted as successful pilots.
export function auditRealReceipt(rows, source) {
  assert.equal(digest(source),TARGET.sourceHash);
  const before=current(rows,'before').rows;
  assert.deepEqual(before,exercise(source));
  const diagnosis=current(rows,'diagnosis');
  assert.equal(diagnosis.diagnosis,'UPGRADE');
  const entry=current(rows,'decision').result;
  assert.equal(entry.verdict,'DRAFT');
  assert.deepEqual(entry.target,TARGET);
  assert.ok(entry.attempt===1||entry.attempt===2);
  assert.ok(guardPattern.test(entry.guard));
  const writes=rows.filter(r=>r.stage==='writer');
  assert.equal(writes.length,entry.attempt);
  assert.deepEqual(writes.map(w=>w.attempt),Array.from({length:entry.attempt},(_,i)=>i+1));
  assert.equal(writes.at(-1).guard, entry.guard);
  const afters=rows.filter(r=>r.stage==='after');
  const validWrites=writes.filter(w=>guardPattern.test(w.guard));
  assert.deepEqual(afters.map(r=>r.attempt),validWrites.map(w=>w.attempt));
  const order=['before','diagnosis'];
  for(const writer of writes) {
    order.push('writer');
    if(guardPattern.test(writer.guard)) order.push('after');
  }
  assert.deepEqual(rows.map(r=>r.stage),[...order,'review','memory','decision']);
  const expected=applyGuard(source,entry.guard);
  for(const result of afters) {
    const writer=writes.find(w=>w.attempt===result.attempt);
    const candidate=applyGuard(source,writer.guard);
    assert.equal(result.candidateHash,digest(candidate));
    assert.deepEqual(result.rows,exercise(candidate));
    assert.equal(result.rows.every(r=>r.pass),result.attempt===entry.attempt);
  }
  assert.equal(afters.at(-1).attempt,entry.attempt);
  assert.equal(entry.candidateHash,digest(expected));
  const review=current(rows,'review');
  assert.equal(review.review,'KEEP');
  assert.equal(review.attempt,entry.attempt);
  const memory=current(rows,'memory').memory;
  assert.equal(memory.recalled,true);
  assert.equal(memory.id,entry.memory);
  assert.equal(entry.review,'KEEP');
  assert.equal(entry.beforePassed,before.filter(r=>r.pass).length);
  assert.equal(entry.afterPassed,afters.at(-1).rows.filter(r=>r.pass).length);
  assert.equal(entry.beforePassed,4);
  assert.equal(entry.afterPassed,8);
  return {target:TARGET, candidate:expected, candidateHash:entry.candidateHash,
    attempts:entry.attempt, before:entry.beforePassed, after:entry.afterPassed,
    review:'KEEP', memoryRecalled:true, disposition:'DRAFT', conditions:entry.conditions};
}

// Compact live logs expose numeric codes rather than raw LLM strings or stdout.
// Recompute the source and candidate outcomes; do not claim artifact bytes read.
export function auditCompactReceipt(rows, source, guards) {
  assert.equal(digest(source),TARGET.sourceHash);
  function verifyResults(entry, actual) {
    assert.deepEqual(entry.passing,actual.map(r=>r.pass));
    assert.deepEqual(entry.exits,actual.map(r=>r.status));
  }
  const before=current(rows,'before');
  verifyResults(before,exercise(source));
  assert.equal(before.passing.filter(Boolean).length,4);
  assert.equal(current(rows,'diagnosis').code,0);
  const decision=current(rows,'decision');
  assert.equal(decision.draft,true);
  assert.ok([1,2].includes(decision.attempt));
  const writers=rows.filter(r=>r.stage==='writer');
  assert.deepEqual(writers.map(w=>w.attempt),Array.from({length:decision.attempt},(_,i)=>i+1));
  const order=['before','diagnosis'];
  for (const writer of writers) {
    order.push('writer');
    if(writer.guardCode===-1) continue;
    assert.ok(Number.isInteger(writer.guardCode)&&writer.guardCode>=0&&writer.guardCode<guards.length);
    const after=rows.filter(r=>r.stage==='after'&&r.attempt===writer.attempt);
    assert.equal(after.length,1);
    verifyResults(after[0],exercise(applyGuard(source,guards[writer.guardCode])));
    assert.equal(after[0].passing.every(Boolean),writer.attempt===decision.attempt);
    order.push('after');
  }
  assert.deepEqual(rows.map(r=>r.stage),[...order,'review','memory','decision']);
  const last=writers.at(-1);
  assert.ok(last.guardCode>=0);
  const reviewer=current(rows,'review');
  assert.equal(reviewer.code,0);
  assert.equal(reviewer.attempt,decision.attempt);
  assert.equal(current(rows,'memory').recalled,true);
  const candidate=applyGuard(source,guards[last.guardCode]);
  return {target:TARGET,candidate,candidateHash:digest(candidate),attempts:decision.attempt,
    before:4,after:8,review:'KEEP',memoryRecalled:true,disposition:'DRAFT'};
}
