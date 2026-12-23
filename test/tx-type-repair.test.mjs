import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { TARGET,commands,exercise,passed,materialize,auditTxReceipt,count,challenge } from '../src/tx-type-repair.mjs';
import { txRepair } from '../scripts/tx-type-repair.mjs';
import { digest } from '../src/repair.mjs';
const source=readFileSync(new URL('../test/fixtures/tx-type-original.sh.txt',import.meta.url),'utf8');
const reply=(id,answers)=>({id,supports:['text'],async generate(){return {content:answers.shift()}}});
test('pinned actual source: 3/8 baseline, one exact command passes all eight',()=>{
  assert.equal(digest(source),TARGET.sourceHash);
  assert.deepEqual(commands.map(c=>passed(exercise(source,c))),[3,6,5,8]);
  assert.equal(count(commands[0],challenge),3);
  assert.equal(count(commands[3],challenge),1);
  assert.throws(()=>materialize(source+'\n',commands[3]));
  assert.throws(()=>materialize(source,'arbitrary'));
});
test('controlled model interface requires exact independent counts and recalls Omega memory',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'nightguard-tx-proof-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const events=[];const emit=r=>events.push({time:new Date().toISOString(),...r});
  const result=await txRepair({source,dir,writer:reply('writer',[commands[3]]),reviewer:reply('reviewer',['1','3']),emit});
  emit({stage:'decision',...result});
  assert.equal(result.verdict,'DRAFT');
  const proof=auditTxReceipt(events,source);assert.equal(proof.before,3);assert.equal(proof.after,8);assert.equal(proof.review,true);assert.equal(proof.memoryRecalled,true);
  for(const change of [
    r=>r[1].index=0,r=>r[2].hash='bad',r=>r[3].candidate=3,r=>r[4].recalled=false,
    r=>r[5].verdict='HOLD',r=>r[0].time='invalid',r=>r.reverse(),r=>r[5].publicationAuthorized=true,
  ]){
    const copy=structuredClone(events);change(copy);assert.throws(()=>auditTxReceipt(copy,source));
  }
  for (const [w,rs,reason] of [[commands[1],[],'REGRESSION'],['invalid',[],'WRITER'],[commands[3],['3','3'],'REVIEW']]){
    const held=await txRepair({source,dir,writer:reply('writer',[w]),reviewer:reply('reviewer',rs)});
    assert.equal(held.reason,reason);assert.equal(held.verdict,'HOLD');
  }
  await assert.rejects(txRepair({source,dir,writer:reply('same',[]),reviewer:reply('same',[])}));
});
