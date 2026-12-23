import test from 'node:test';
import assert from 'node:assert/strict';
import { auditPublicationReceipt,auditHeldPublication,auditOperatorRecovery } from '../src/publication-receipt.mjs';
import { readFileSync } from 'node:fs';
import { materialize,proposals,FIRST_ATTEMPT_HASH } from '../scripts/draft-publication-pilot.mjs';
import { digest } from '../src/repair.mjs';
test('receipt binds all three crash boundaries, candidate, decision and timestamp',()=>{
  const writes=['branch','tree','commit','advance','draft'];
  const before=['branch','advance','draft'].map(stopAt=>{
    const before=writes.slice(0,writes.indexOf(stopAt)+1);
    return {stopAt,killed:true,before,after:before,exit:2,prCount:stopAt==='draft'?1:0,pass:false}
  });
  const after=before.map(row=>({...row,after:writes,exit:0,prCount:1,pass:true}));
  const candidate='verified code';
  const hash=digest(candidate);
  const events=[
    {stage:'before',runs:before},{stage:'writer',index:0},{stage:'after',runs:after,hash},
    {stage:'review',advice:'KEEP'},{stage:'memory',recalled:true},
    {stage:'decision',verdict:'DRAFT',proposal:0,hash,recalled:true,publicationAuthorized:false},
  ].map((row,i)=>({...row,time:new Date(1000*i).toISOString()}));
  const receipt=auditPublicationReceipt(events,candidate,0);
  assert.equal(receipt.after,3);assert.equal(receipt.actualGitHubMutations,0);
  for(const change of [
    r=>r[2].runs[0].after.push('draft'),r=>r[2].runs[0].prCount=2,
    r=>r[3].advice='REVIEW',r=>r[4].recalled=false,r=>r[5].verdict='HOLD',
    r=>r[2].hash='wrong',r=>r[1].index=2,r=>r[1].time='invalid',
    r=>r[0].runs[1].exit=0,r=>r[2].runs[0].killed=false,
    r=>r.reverse(),r=>r[5].publicationAuthorized=true,
  ]){
    const changed=structuredClone(events);change(changed);
    assert.throws(()=>auditPublicationReceipt(changed,candidate,0));
  }
  assert.throws(()=>auditPublicationReceipt(events,candidate+'!',0));
  assert.throws(()=>auditPublicationReceipt(events,candidate,2));
  const feedback={stage:'feedback',time:events[0].time,priorHash:'abc',priorWriter:2,attempt:2};
  const second=[events[0],feedback,...events.slice(1)];
  assert.equal(auditPublicationReceipt(second,candidate,0,'abc').after,3);
  assert.throws(()=>auditPublicationReceipt(second,candidate,0,'different'));
  assert.throws(()=>auditPublicationReceipt(second,candidate,0));
});

test('both actual held receipts and independent operator replay remain distinct',()=>{
  const load=name=>readFileSync(new URL('../runs/'+name+'/events.jsonl',import.meta.url),'utf8').trim().split('\n').map(JSON.parse);
  const baseline=readFileSync(new URL('./fixtures/draft-publication-baseline.txt',import.meta.url),'utf8');
  const bad=materialize(baseline,proposals[2]);
  const first=load('draft-publication-2026-12-23-first');
  const retry=load('draft-publication-2026-12-23-retry');
  assert.equal(auditHeldPublication(first,bad).verdict,'HOLD');
  assert.equal(auditHeldPublication(retry,bad,FIRST_ATTEMPT_HASH).verdict,'HOLD');
  for(const change of [r=>r[2].runs[0].killed=true,r=>r[2].runs[1].prCount=1,r=>r[3].verdict='DRAFT',r=>r[1].index=0]){
    const badRows=structuredClone(first);change(badRows);assert.throws(()=>auditHeldPublication(badRows,bad));
  }
  const probe=JSON.parse(readFileSync(new URL('../runs/draft-publication-2026-12-23-operator/probe.json',import.meta.url),'utf8'));
  assert.equal(auditOperatorRecovery(probe).passed,3);
  assert.throws(()=>auditOperatorRecovery(first[0].runs));
});
