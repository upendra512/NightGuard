import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { repairReal, applyGuard, exercise, TARGET, validSampleRows } from '../src/real-repair.mjs';
import { liveRepair, appendStageOnce } from '../scripts/real-repair.mjs';
import { digest } from '../src/repair.mjs';
const source=readFileSync(new URL('../examples/real-repair/moving-average.py',import.meta.url),'utf8');
const correct='if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
const wrong='if WINDOW < 0 and FIELD < 0: sys.exit("window and field must be positive integers")';
function setup(t, replies) {
  const dir=mkdtempSync(join(tmpdir(),'real-repair-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const prompts=[];
  const model={id:'repair-test',supports:['text'], async generate({messages}) {
    prompts.push(messages.at(-1).content);
    if (!replies.length) throw Error('unexpected model call');
    return {content:replies.shift()};
  }};
  return {dir,model,prompts};
}
test('pinned genuine source: four regressions fail and four controls pass before repair',()=>{
  assert.equal(digest(source),TARGET.sourceHash);
  const before=exercise(source);
  assert.equal(before.filter(x=>x.pass).length,4);
  assert.ok(before.filter(x=>x.regression).every(x=>!x.pass&&x.status===0));
  assert.ok(exercise(applyGuard(source,correct)).every(x=>x.pass));
});
test('reject arbitrary code and source mismatch',()=>{
  assert.throws(()=>applyGuard(source,'import os'));
  assert.throws(()=>applyGuard(source+'\n',correct));
});
test('generates bounded candidate, recalls Omega memory and resumes without new calls',async t=>{
  const {dir,model,prompts}=setup(t,['UPGRADE',correct,'KEEP']);
  const result=await repairReal({source,dir,model});
  assert.equal(result.verdict,'DRAFT');
  assert.equal(result.beforePassed,4); assert.equal(result.afterPassed,8);
  assert.equal(digest(readFileSync(join(dir,'candidate.py'))),result.candidateHash);
  assert.equal(JSON.parse(readFileSync(join(dir,'memory-recall.json'))).recalled,true);
  assert.deepEqual(await repairReal({source,dir,model}),result);
  assert.equal(prompts.length,3);
});
test('retain failed attempt and recover at second writer stage',async t=>{
  const {dir,model}=setup(t,['UPGRADE',wrong,correct,'KEEP']);
  const r=await repairReal({source,dir,model});
  assert.equal(r.attempt,2);
  assert.ok(JSON.parse(readFileSync(join(dir,'after-1.json'))).rows.some(x=>!x.pass));
});
test('triage dissent and reviewer dissent block draft',async t=>{
  for (const replies of [['REVIEW'],['UPGRADE',correct,'REVIEW']]) {
    const {dir,model}=setup(t,replies);
    assert.equal((await repairReal({source,dir,model})).verdict,'HOLD');
  }
});
test('untrusted output and exhausted attempts hold',async t=>{
  const {dir,model}=setup(t,['UPGRADE','print(1)',wrong]);
  assert.equal((await repairReal({source,dir,model})).verdict,'HOLD');
  await assert.rejects(repairReal({source:source+' ',dir,model}),/authorized base/);
});
test('live fetch uses pinned URL and fails closed on missing source',async t=>{
  const {dir,model}=setup(t,['UPGRADE',correct,'KEEP']);
  const result=await liveRepair({dir,model,emit:()=>{},get:async url=>{
    assert.match(url,new RegExp(TARGET.base));return {ok:true,text:async()=>source};
  }});
  assert.equal(result.verdict,'DRAFT');
  await assert.rejects(liveRepair({dir,model,get:async()=>({ok:false})}),/unavailable/);
});
for (const failedStage of ['diagnosis','writer','after','review','memory']) {
  test('restart after persisted '+failedStage+' does not repeat completed inference',async t=>{
    const {dir,model,prompts}=setup(t,['UPGRADE',correct,'KEEP']);
    await assert.rejects(repairReal({source,dir,model,emit:row=>{
      if(row.stage===failedStage)throw Error('controlled process interruption');
    }}),/controlled process interruption/);
    const result=await repairReal({source,dir,model});
    assert.equal(result.verdict,'DRAFT');
    assert.equal(prompts.length,3);
  });
}
test('review sees exact guard, observed exit codes and passing count',async t=>{
  const {dir,model,prompts}=setup(t,['UPGRADE',correct,'REVIEW']);
  assert.equal((await repairReal({source,dir,model})).verdict,'HOLD');
  assert.ok(prompts[2].includes(correct));
  assert.match(prompts[2],/Observed: 1,1,1,1,0,0,0,0/);
  assert.match(prompts[2],/passed: 8\/8/);
});
test('separate reviewer provider handles only the review stage and dissent still holds',async t=>{
  const {dir,model,prompts}=setup(t,['UPGRADE',correct]);
  const reviewPrompts=[];
  const reviewer={id:'separate-reviewer',supports:['text'],async generate({messages}){
    reviewPrompts.push(messages.at(-1).content);return {content:'REVIEW'};
  }};
  assert.equal((await repairReal({source,dir,model,reviewer})).verdict,'HOLD');
  assert.equal(prompts.length,2);
  assert.equal(reviewPrompts.length,1);
  assert.ok(reviewPrompts[0].includes(correct));
});

test('journal replay retains distinct writer attempts but rejects conflicting duplicates',()=>{
  const rows=[],appends=[];
  const append=row=>appends.push(row);
  const first={stage:'writer',attempt:1,guard:'bad'};
  const second={stage:'writer',attempt:2,guard:'good'};
  assert.equal(appendStageOnce(rows,first,append),true);
  assert.equal(appendStageOnce(rows,structuredClone(first),append),false);
  assert.equal(appendStageOnce(rows,second,append),true);
  assert.throws(()=>appendStageOnce(rows,{...first,guard:'tampered'},append),/Conflicting replay receipt/);
  assert.deepEqual(appends,[first,second]);
  assert.deepEqual(rows,appends);
});

test('damaged baseline receipt cannot manufacture a passing draft or repeat the completed check', async t => {
  const {dir,model,prompts}=setup(t,['UPGRADE',correct,'KEEP']);
  const path=join(dir,'before.json');
  await assert.rejects(repairReal({source,dir,model,emit:row=>{
    if(row.stage==='before')throw Error('interrupted');
  }}),/interrupted/);
  const saved=JSON.parse(readFileSync(path,'utf8'));
  assert.equal(saved.sourceHash,TARGET.sourceHash);
  for(const change of [
    value=>value.rows=[],
    value=>value.sourceHash='bad',
    value=>value.rows[0].pass=true,
    value=>value.rows[0].name='unexpected',
    value=>value.rows[0].regression=false,
    value=>value.rows[0].stdout=null,
    value=>value.rows[0].status='0',
    value=>value.rows[0].stderr='x'.repeat(32769),
  ]){
    const copy=structuredClone(saved); change(copy); writeFileSync(path,JSON.stringify(copy));
    await assert.rejects(repairReal({source,dir,model,check:()=>assert.fail('check reran')}),/Invalid or stale/);
  }
  assert.equal(prompts.length,0);
  assert.equal(existsSync(join(dir,'candidate.py')),false);
  writeFileSync(path,JSON.stringify(saved));
  const result=await repairReal({source,dir,model});
  assert.equal(result.verdict,'DRAFT');
  assert.equal(prompts.length,3);
});

test('a cached candidate check is tied to the exact proposed bytes',async t=>{
  const {dir,model,prompts}=setup(t,['UPGRADE',correct,'KEEP']);
  await assert.rejects(repairReal({source,dir,model,emit:row=>{
    if(row.stage==='after')throw Error('interrupted');
  }}),/interrupted/);
  const after=JSON.parse(readFileSync(join(dir,'after-1.json'),'utf8'));
  assert.equal(after.sourceHash,digest(applyGuard(source,correct)));
  assert.ok(validSampleRows(after.rows));
  assert.equal(validSampleRows(null),false);
  // A different but grammar-valid writer answer cannot reuse the prior test.
  writeFileSync(join(dir,'writer-1.json'),JSON.stringify(wrong));
  await assert.rejects(repairReal({source,dir,model,check:()=>assert.fail('check reran')}),/Invalid or stale check receipt: after-1/);
  assert.equal(prompts.length,2);
  assert.equal(existsSync(join(dir,'candidate.py')),false);
});

test('lost durable Omega memory after checkpoint cannot be claimed as recalled',async t=>{
  const {dir,model,prompts}=setup(t,['UPGRADE',correct,'KEEP']);
  await assert.rejects(repairReal({source,dir,model,emit:row=>{
    if(row.stage==='memory')throw Error('interrupted');
  }}),/interrupted/);
  rmSync(join(dir,'memory.json'));
  const result=await repairReal({source,dir,model,check:()=>assert.fail('check reran')});
  assert.equal(result.verdict,'HOLD');
  assert.equal(result.reason,'durable memory recall failed');
  assert.equal(prompts.length,3);
  assert.equal(existsSync(join(dir,'candidate.py')),false);
});
