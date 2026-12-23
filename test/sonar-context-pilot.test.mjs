import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync,mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { baselineHash,baselineSource,materialize,exercise,auditContext,pilot,proposals } from '../scripts/sonar-context-pilot.mjs';
import { digest } from '../src/repair.mjs';

test('exact production baseline reproduces 22 ambiguous identities and six incomplete repairs fail',async()=>{
  const audit=await auditContext();
  assert.equal(digest(baselineSource()),baselineHash);
  assert.equal(audit.before.total,54);
  assert.equal(audit.before.passed,32);
  assert.equal(audit.before.falseClears,22);
  assert.deepEqual(audit.variants.map(v=>v.falseClears),[10,10,4,6,2,2,0]);
  assert.equal(audit.variants[6].passed,54);
  assert.equal(audit.before.rows.filter(r=>r.expected).length,2);
  assert.throws(()=>materialize(baselineSource()+'\n',proposals[6]));
  assert.throws(()=>materialize(baselineSource(),'true'));
  await assert.rejects(exercise('throw Error("no")'));
});
const model=(id,content)=>({id,supports:['text'],async generate(){
  if(content===null)throw Error('private provider failure');
  return {content};
}});
test('real Omega SDK and memory: only correct candidate and independent reviewer may draft',async t=>{
  for(const [triage,expression,review,reason] of [
    ['UPGRADE',proposals[6],'KEEP',undefined],
    ['REVIEW',proposals[6],'KEEP','TRIAGE_NOT_APPROVED'],
    ['UPGRADE',proposals[5],'KEEP','REGRESSION'],
    ['UPGRADE','arbitrary code','KEEP','WRITER_INVALID'],
    ['UPGRADE',null,'KEEP','WRITER_INVALID'],
    ['UPGRADE',proposals[6],'REVIEW','REVIEW_NOT_APPROVED'],
    ['UPGRADE',proposals[6],null,'REVIEW_NOT_APPROVED'],
  ]){
    const dir=mkdtempSync(join(tmpdir(),'ng-context-test-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const events=[];
    const result=await pilot({triage:model('triage',triage),writer:model('writer',expression),
      reviewer:model('review',review),dir,emit:r=>events.push(r)});
    assert.equal(result.verdict,reason?'HOLD':'DRAFT');
    assert.equal(result.reason,reason);
    const candidate=join(dir,'candidate.mjs');
    assert.equal(existsSync(candidate),!reason);
    if(!reason){
      assert.equal(readFileSync(candidate,'utf8'),materialize(baselineSource(),proposals[6]));
      assert.equal(digest(readFileSync(candidate)),result.candidateHash);
      assert.equal(events.find(e=>e.stage==='memory').recalled,true);
    }
    assert.doesNotMatch(JSON.stringify(events),/private provider failure|arbitrary code/);
  }
  const same=model('same','KEEP');
  await assert.rejects(pilot({triage:same,writer:same,reviewer:same,dir:'/unused'}));
});
