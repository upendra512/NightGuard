import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { heldWorkerDir,auditWorkerHold,feedbackWriter,auditEscalation } from '../src/worker-escalation.mjs';
import { waitLines } from '../src/worker-status-repair.mjs';
import { escalatedWorkerRepair } from '../scripts/worker-status-escalation.mjs';
const source=readFileSync(new URL('./fixtures/tx-type-original.sh.txt',import.meta.url),'utf8');
const held=readFileSync(new URL('../'+heldWorkerDir+'/events.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
test('verify actual rejected candidate including early exit evidence; no retroactive pass',()=>{
  const receipt=auditWorkerHold(held,source);
  assert.equal(receipt.after,2);
  assert.deepEqual(receipt.failure,{workers:[7,0,0],status:7,completed:1});
  for(const edit of [r=>r[1].index=2,r=>r[2].hash='bad',r=>r[2].rows[1].completed=3,r=>r[3].verdict='DRAFT',r=>r[0].time='invalid']) {
    const copy=structuredClone(held);edit(copy);assert.throws(()=>auditWorkerHold(copy,source));
  }
});
test('counterexample feedback and strong independent review use unchanged safety checks',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'nightguard-worker-escalation-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const events=[];
  const emit=r=>events.push({time:new Date().toISOString(),...r});
  const writer={id:'controlled-writer',supports:['text'],async generate({messages}){
    assert.match(messages.findLast(m=>m.role==='user').content,/parent exit 7, only 1 of 3/);
    return {content:waitLines[2]};
  }};
  const reviewer={id:'controlled-reviewer',supports:['text'],async generate(){return {content:'1 0 0'}}};
  const verified=await escalatedWorkerRepair({source,heldRows:held,writer,reviewer,dir,emit});
  emit({stage:'decision',...verified});
  const receipt=auditEscalation(events,held,source);
  assert.equal(receipt.after,7);
  assert.equal(receipt.review,'1 0 0');
  assert.equal(receipt.memoryRecalled,true);
  for(const edit of [r=>r[0].run=0,r=>r[0].hash='bad',r=>r[0].failure.completed=3,r=>r[0].time='invalid']) {
    const copy=structuredClone(events);edit(copy);assert.throws(()=>auditEscalation(copy,held,source));
  }
  await assert.rejects(feedbackWriter(writer,auditWorkerHold(held,source)).generate({messages:[]}));
  const blocked=await escalatedWorkerRepair({source,heldRows:held,dir,writer,reviewer:{...reviewer,async generate(){return {content:'0 0 0'}}}});
  assert.equal(blocked.verdict,'HOLD');assert.equal(blocked.reason,'REVIEW');
});
