import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { waitLines,exerciseWorkers,workerCount,workerChallenge,workerReviewPrompt,materializeWorkers,auditWorkerReceipt } from '../src/worker-status-repair.mjs';
import { workerRepair } from '../scripts/worker-status-repair.mjs';
const source=readFileSync(new URL('./fixtures/tx-type-original.sh.txt',import.meta.url),'utf8');
const model=(id,answer)=>({id,supports:['text'],async generate(){return {content:answer}}});
test('real Bash workers reproduce silent background failure and require waiting every PID',()=>{
  const original=exerciseWorkers(source,null);
  assert.equal(workerCount(original),2);
  assert.ok(original.every(r=>r.completed===r.workers.length));
  const after=exerciseWorkers(source,waitLines[2]);
  assert.equal(workerCount(after),7);
  assert.ok(after.every(r=>r.completed===r.workers.length));
  for(const index of [0,1,3])assert.ok(workerCount(exerciseWorkers(source,waitLines[index]))<7);
  assert.equal(workerChallenge(source,waitLines[2]),'1 0 0');
  assert.throws(()=>materializeWorkers(source+'\n',waitLines[2]));
  assert.throws(()=>materializeWorkers(source,'arbitrary'));
  assert.throws(()=>workerReviewPrompt('arbitrary'));
});
test('bounded writer, independent strong reviewer, actual exit tests and Omega recall with fail-closed receipts',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'nightguard-worker-proof-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const events=[];
  const emit=r=>events.push({time:new Date().toISOString(),...r});
  const verified=await workerRepair({source,dir,emit,writer:model('writer',waitLines[2]),reviewer:model('reviewer','1 0 0')});
  emit({stage:'decision',...verified});
  const proof=auditWorkerReceipt(events,source);
  assert.equal(proof.after,7);
  assert.equal(proof.review,'1 0 0');
  assert.equal(proof.memoryRecalled,true);
  for(const change of [r=>r[1].index=1,r=>r[2].hash='bad',r=>r[3].predicted='0 0 0',r=>r[4].recalled=false,r=>r.at(-1).verdict='HOLD',r=>r[0].time='invalid']) {
    const copy=structuredClone(events);change(copy);assert.throws(()=>auditWorkerReceipt(copy,source));
  }
  for(const [line,answer,reason] of [['invalid','1 0 0','WRITER'],[waitLines[1],'1 0 0','REGRESSION'],[waitLines[2],'0 0 0','REVIEW']]) {
    const held=await workerRepair({source,dir,writer:model('writer',line),reviewer:model('reviewer',answer)});
    assert.equal(held.verdict,'HOLD');assert.equal(held.reason,reason);
  }
  await assert.rejects(workerRepair({source,dir,writer:model('same',waitLines[2]),reviewer:model('same','1 0 0')}));
});
