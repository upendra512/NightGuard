import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildCheckpointCandidate,options,normalizeCheckpoint,isCheckpointProbe,BASELINE_HASH} from '../src/checkpoint-repair.mjs';
import {checkpointRepair} from '../scripts/checkpoint-repair.mjs';
import {digest} from '../src/repair.mjs';
const source=readFileSync(new URL('./fixtures/checkpoint-baseline.txt',import.meta.url),'utf8');
const [b,a]=options[0].split('\n');
const [bb,aa]=options[3].split('\n');
const good={killed:true,receipts:true,firstChecks:2,totalChecks:2,modelCalls:3,resumed:true,memory:true};
const bad={...good,totalChecks:4};
const model=value=>({id:'controlled-checkpoint',supports:['text'],async generate(){if(value===null)throw Error('unavailable');return {content:value};}});
test('candidate changes exactly two pinned statements, rejects arbitrary writes',()=>{
  assert.equal(digest(source),BASELINE_HASH);
  assert.equal(normalizeCheckpoint('  '+options[3]+'\n'),options[3]);
  for(const invalid of [null,'process.exit(0)',options[3]+'\n// extra'])assert.equal(normalizeCheckpoint(invalid),'INVALID');
  assert.equal(buildCheckpointCandidate(source,options[0]),source);
  const candidate=buildCheckpointCandidate(source,options[3]);
  assert.equal(candidate,source.replace(b,bb).replace(a,aa));
  assert.throws(()=>buildCheckpointCandidate(source+' ',options[3]));
  assert.throws(()=>buildCheckpointCandidate(source,'arbitrary'));
  assert.equal(isCheckpointProbe(good,2),true);
  for(const key of Object.keys(good))assert.equal(isCheckpointProbe({...good,[key]:null},2),false);
  assert.equal(isCheckpointProbe(undefined,2),false);
});
test('authorizes only real resume proof and a separate approving reviewer',async()=>{
  const emitted=[];
  let calls=0;
  const result=await checkpointRepair({source,writer:model(options[3]),reviewer:model('KEEP'),
    probe:async bytes=>{calls++;return bytes===source?bad:good;},emit:r=>emitted.push(r)});
  assert.equal(result.draft,true);assert.equal(calls,2);assert.equal(result.hash,digest(result.candidate));
  assert.deepEqual(emitted.map(r=>r.stage),['before','writer','after','review']);
  for(const [writer,reviewer,probe,reason] of [
    [options[3],'KEEP',()=>good,'BASELINE_NOT_REPRODUCED'],
    ['INVALID','KEEP',()=>bad,'WRITER_UNAVAILABLE_OR_INVALID'],
    [options[0],'KEEP',()=>bad,'WRITER_UNAVAILABLE_OR_INVALID'],
    [null,'KEEP',()=>bad,'WRITER_UNAVAILABLE_OR_INVALID'],
    [options[1],'KEEP',()=>bad,'RECOVERY_PROBE_FAILED'],
    [options[3],'REVIEW',bytes=>bytes===source?bad:good,'REVIEW_NOT_APPROVED'],
  ])assert.deepEqual(await checkpointRepair({source,writer:model(writer),reviewer:model(reviewer),probe}),{draft:false,reason});
  await assert.rejects(checkpointRepair({source:source+' ',writer:model(options[3]),reviewer:model('KEEP'),probe:()=>bad}));
});

test('real SIGKILL resume performs no additional completed test stages', {skip:process.platform==='win32'},()=>{
  const p=spawnSync(process.execPath,[fileURLToPath(new URL('./fixtures/checkpoint-probe.mjs',import.meta.url))],{encoding:'utf8',timeout:90000});
  assert.equal(p.status,0,p.stderr);
  assert.equal(isCheckpointProbe(JSON.parse(p.stdout.trim()),2),true);
  assert.equal(digest(buildCheckpointCandidate(source,options[3])),'8caabb97aff99cc86cd429627c460fb2db99d3b1d2acaff222c820e4a35a1860');
});
