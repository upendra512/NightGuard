import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reviewPanel} from '../scripts/sonar-context-panel.mjs';
import {proposals,baselineSource} from '../scripts/sonar-context-pilot.mjs';
const source=readFileSync(new URL('../src/github.mjs',import.meta.url),'utf8');
const model=(id,values)=>({id,supports:['text'],async generate(){
  const content=values.shift();
  if(content===null)throw Error('private provider error');
  return {content};
}});
test('panel distinguishes a real correction from incomplete variants and is never publication approval',async t=>{
  for(const [expression,replies,verdict] of [
    [proposals[6],['REVIEW','KEEP','REVIEW'],'CALIBRATED'],
    [proposals[6],['KEEP','KEEP','KEEP'],'HOLD'],
    [proposals[5],['REVIEW','KEEP','REVIEW'],'HOLD'],
    [null,['REVIEW',null,'REVIEW'],'HOLD'],
  ]){
    const dir=mkdtempSync(join(tmpdir(),'ng-context-panel-'));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const events=[];
    const p=await reviewPanel({source,dir,writer:model('writer',[expression]),reviewer:model('review',replies),emit:r=>events.push(r)});
    assert.equal(p.verdict,verdict);
    assert.equal(p.publicationAuthorized,false);
    assert.equal(p.recalled,true);
    assert.deepEqual(events.filter(r=>r.stage==='challenge').map(r=>r.expected),['REVIEW','KEEP','REVIEW']);
    assert.doesNotMatch(JSON.stringify(events),/private provider error/);
  }
  const writer=model('writer',[]),reviewer=model('reviewer',[]);
  await assert.rejects(reviewPanel({source,writer,reviewer:writer}),/Independent/);
  await assert.rejects(reviewPanel({source:baselineSource(),writer,reviewer}),/Expected exact/);
});
