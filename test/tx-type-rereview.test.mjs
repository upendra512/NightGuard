import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { heldDir,recoverHeldCandidate,reviewCases,reviewCommands,reviewPrompt,auditReReview,auditHeldReReview } from '../src/tx-type-rereview.mjs';
import { count } from '../src/tx-type-repair.mjs';
import { rereview } from '../scripts/tx-type-rereview.mjs';
const source=readFileSync(new URL('../test/fixtures/tx-type-original.sh.txt',import.meta.url),'utf8');
const held=readFileSync(new URL('../'+heldDir+'/events.jsonl',import.meta.url),'utf8').trim().split('\n').map(line=>JSON.parse(line));
const model=answers=>({id:'controlled-not-live',supports:['text'],async generate(){return {content:answers.shift()}}});
test('retain actual held receipt, verify the exact writer patch and reject edits to original dissent',()=>{
  const candidate=recoverHeldCandidate(held,source);
  assert.match(candidate.candidate,/grep -cx/);
  for(const edit of [
    r=>r[1].index=2,r=>r[2].hash='bad',r=>r[3].baseline=3,r=>r[4].verdict='DRAFT',r=>r[0].time='invalid',
  ]) {
    const changed=structuredClone(held);edit(changed);assert.throws(()=>recoverHeldCandidate(changed,source));
  }
  assert.throws(()=>recoverHeldCandidate(held,source+'\n'));
  assert.throws(()=>reviewPrompt(reviewCases[0],'arbitrary'));
  assert.match(reviewPrompt(reviewCases[0],reviewCommands[1]),/without -x a substring anywhere/);
});
test('second review preserves original three-line case and requires all six actual count predictions',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'nightguard-tx-review-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const expected=reviewCases.flatMap(values=>reviewCommands.map(command=>String(count(command,values))));
  assert.deepEqual(expected,['1','3','0','1','2','2']);
  const events=[];
  const emit=r=>events.push({time:new Date().toISOString(),...r});
  const verified=await rereview({source,heldRows:held,reviewer:model([...expected]),dir,emit});
  emit({stage:'decision',...verified});
  const receipt=auditReReview(events,held,source);
  assert.equal(receipt.review,6);
  assert.equal(receipt.memoryRecalled,true);
  assert.equal(verified.publicationAuthorized,false);
  for(const mutate of [
    r=>r[0].heldRun=0,r=>r[0].hash='bad',r=>r[1].case=2,r=>r[1].command=1,r=>r[1].predicted=0,
    r=>r[7].recalled=false,r=>r[8].hash='bad',r=>r[8].publicationAuthorized=true,
  ]) {
    const changed=structuredClone(events);mutate(changed);assert.throws(()=>auditReReview(changed,held,source));
  }
  const blocked=await rereview({source,heldRows:held,reviewer:model(['1','1','0','1','2','2']),dir});
  assert.equal(blocked.verdict,'HOLD');
  const malformed=await rereview({source,heldRows:held,reviewer:model(['invalid',...expected.slice(1)]),dir});
  assert.equal(malformed.verdict,'HOLD');
});

test('second live HOLD retained and never converted to a successful receipt',()=>{
  const second=readFileSync(new URL('../runs/2026-12-23-tx-type-rereview-51377125219/events.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(auditHeldReReview(second,held,source),{verdict:'HOLD',expected:[1,3,0,1,2,2],predicted:[0,0,0,0,0,0],matched:1,total:6,publicationAuthorized:false});
  assert.throws(()=>auditReReview(second,held,source));
  for(const mutate of [r=>r[0].hash='bad',r=>r[1].case=1,r=>r[1].command=1,r=>r[1].predicted=99,r=>r.at(-1).verdict='DRAFT',r=>r.at(-1).publicationAuthorized=true]) {
    const changed=structuredClone(second);mutate(changed);assert.throws(()=>auditHeldReReview(changed,held,source));
  }
});
