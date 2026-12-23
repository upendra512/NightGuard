import test from 'node:test';
import assert from 'node:assert/strict';
import { auditPublicationReceipt } from '../src/publication-receipt.mjs';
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
