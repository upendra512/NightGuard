import test from 'node:test';
import assert from 'node:assert/strict';
import {judgeProof,renderProof} from '../scripts/judge-proof.mjs';

test('judge proof replays protected archives, actual process termination and current source', {skip:process.platform==='win32'}, async()=>{
  const p=await judgeProof();
  assert.equal(p.passed,true);
  assert.equal(p.observations,104);
  assert.deepEqual(p.shifts.map(s=>s.gaps),[0,0]);
  assert.equal(p.priorRelease.wrongSha,'HOLD');
  assert.equal(p.recovery.killed,true);
  assert.equal(p.recovery.totalChecks,2);
  assert.deepEqual(p.identity,{before:32,after:54,total:54,falseClearsBefore:22,falseClearsAfter:0,incompleteVariantsRejected:6});
  const report=renderProof(p);
  assert.match(report,/not autonomous repair counts/);
  assert.match(report,/wrong SHA: HOLD/);
  assert.match(report,/22 → 0/);
  assert.match(report,/offline mechanics only/);
  assert.match(report,/Latest live context pilot: HOLD; advisory panel HOLD/);
  assert.match(report,/Result: PASS/);
  assert.match(renderProof({...p,passed:false}),/Result: HOLD/);
});
