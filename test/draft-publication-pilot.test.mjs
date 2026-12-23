import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync,mkdtempSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { materialize,publicationPilot,proposals,SOURCE_HASH,verifiedFeedback,FIRST_ATTEMPT_HASH } from '../scripts/draft-publication-pilot.mjs';
import { digest } from '../src/repair.mjs';
const source=readFileSync(new URL('./fixtures/draft-publication-baseline.txt',import.meta.url),'utf8');
const verdict=(id,content)=>({id,supports:['text'],async generate(){return {content}}});
const before=['branch','advance','draft'].map(stopAt=>({stopAt,killed:true,pass:false,exit:2}));
const after=before.map(row=>({...row,pass:true,exit:0}));
test('exact current baseline and bounded source integration',()=>{
  assert.equal(digest(source),SOURCE_HASH);
  const result=materialize(source,proposals[0]);
  assert.match(result,/return resumeDraftPublication\(\{ plan, transport \}\)/);
  assert.match(result,/const plan=prepareForkDraft/);
  assert.throws(()=>materialize(source+'\n',proposals[0]));
  assert.throws(()=>materialize(source,'arbitrary code'));
});
test('model interface with independently observed crash evidence and durable Omega recall',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'draft-pilot-test-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const rows=[];
  const args={source,writer:verdict('writer',proposals[0]),reviewer:verdict('reviewer','KEEP'),
    probe:async bytes=>bytes===source?before:after,dir,emit:row=>rows.push(row)};
  const result=await publicationPilot(args);
  assert.equal(result.verdict,'DRAFT');assert.equal(result.recalled,true);assert.equal(result.publicationAuthorized,false);
  assert.deepEqual(rows.map(r=>r.stage),['before','writer','after','review','memory']);
  assert.equal((await publicationPilot({...args,reviewer:verdict('reviewer','REVIEW')})).verdict,'HOLD');
  assert.equal((await publicationPilot({...args,writer:verdict('writer','bad')})).reason,'WRITER');
  assert.equal((await publicationPilot({...args,probe:async()=>before})).reason,'RECOVERY');
  assert.equal((await publicationPilot({...args,probe:async()=>after})).reason,'BASELINE');
  await assert.rejects(publicationPilot({...args,writer:args.reviewer}));
  const prior=readFileSync(new URL('../runs/draft-publication-2026-12-23-first/events.jsonl',import.meta.url),'utf8');
  assert.equal(verifiedFeedback(prior).priorHash,FIRST_ATTEMPT_HASH);
  assert.throws(()=>verifiedFeedback(prior+' '),/mismatch/);
  rows.length=0;
  assert.equal((await publicationPilot({...args,prior})).verdict,'DRAFT');
  assert.deepEqual(rows.map(r=>r.stage),['before','feedback','writer','after','review','memory']);
});
