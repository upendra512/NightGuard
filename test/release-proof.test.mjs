import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { qualifyRelease,auditReleaseProof,releaseRepo,releaseProject } from '../src/release-proof.mjs';
import { parseOptions,persistProof } from '../scripts/qualify.mjs';

const sha='a'.repeat(40), other='b'.repeat(40), when='2026-12-23T13:00:00Z';
const good={status:'completed',conclusion:'success'};
const run={id:100,run_attempt:1,workflow_id:458338465,path:'.github/workflows/tests.yml',
  head_sha:sha,head_branch:'main',event:'push',...good,repository:{full_name:releaseRepo},
  head_repository:{full_name:releaseRepo},updated_at:when};
const common=['Verify repository runtime pin against its engine requirement','Verify the original evidence and continuous shift duration'];
const job=(id,name,names)=>({id,name,run_id:100,run_attempt:1,head_sha:sha,...good,completed_at:when,
  steps:names.map((name,i)=>({name,number:i+1,...good}))});
const jobs={total_count:3,jobs:[
  job(200,'verify (22.18.0)',[common[0],'Compatibility tests (Node 22)',common[1]]),
  job(201,'verify (24.x)',[common[0],'Compatibility tests and native LCOV (Node 24)','Publish coverage',common[1]]),
  job(202,'sonarqube',['Require LCOV report','Analyze and enforce quality gate']),
]};
const official={total_count:1,check_runs:[{id:300,app:{id:12526,slug:'sonarqubecloud'},name:'SonarCloud Code Analysis',
  head_sha:sha,...good,completed_at:when,details_url:'https://sonarcloud.io/dashboard?id='+releaseProject+'&branch=main'}]};
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function mock(mutate=()=>{},calls=[]) {
  const counts={};
  return async(input,options)=>{
    const url=new URL(input); assert.equal(options.redirect,'error');
    let key,data;
    if(url.hostname==='api.github.com'){
      assert.equal(options.headers.Authorization,'Bearer test-token');
      assert.ok(url.pathname.startsWith('/repos/'+releaseRepo+'/'));
      if(url.pathname.endsWith('/commits/main')){key='head';data={sha};}
      else if(url.pathname.endsWith('/tests.yml/runs')){
        key='listing';data={workflow_runs:[run]};assert.equal(url.searchParams.get('head_sha'),sha);
        assert.equal(url.searchParams.get('event'),'push');
      }else if(url.pathname.endsWith('/attempts/1/jobs')){key='jobs';data=jobs;assert.equal(url.searchParams.get('per_page'),'100');}
      else if(url.pathname.endsWith('/attempts/1')){key='attempt';data=run;}
      else {key='official';data=official;assert.ok(url.pathname.endsWith('/commits/'+sha+'/check-runs'));
        assert.equal(url.searchParams.get('check_name'),'SonarCloud Code Analysis');}
    }else{
      assert.equal(url.hostname,'sonarcloud.io');assert.equal(options.headers,undefined);
      if(url.pathname.endsWith('/project_analyses/search')){key='analysis';data={analyses:[{revision:sha,key:'analysis-1'}]};assert.equal(url.searchParams.get('project'),releaseProject);}
      else{key='quality';data={projectStatus:{status:'OK'}};assert.ok(['analysis-1','analysis-2'].includes(url.searchParams.get('analysisId')));}
    }
    counts[key]=(counts[key]||0)+1; calls.push(key);
    const copy=structuredClone(data);mutate(key,copy,counts[key]);
    return Response.json(copy);
  };
}
const inspect=options=>qualifyRelease({expected:sha,token:'test-token',get:mock(),...options});
const model=reply=>({id:'controlled-release',supports:['text'],async generate({messages}){
  const prompt=messages.at(-1).content;
  assert.doesNotMatch(prompt,/test-token|https:|repo|attacker/);
  if(reply===null)throw Error('private provider error');
  return {content:reply};
}});
test('release qualification binds both complete snapshots, current attempts, required job steps and official app',async()=>{
  const calls=[];
  const receipt=await inspect({get:mock(undefined,calls)});
  assert.equal(receipt.decision,'READY');assert.equal(receipt.advice,'NOT_REQUESTED');
  assert.equal(receipt.stable,true);assert.deepEqual(receipt.first,receipt.second);
  assert.deepEqual(auditReleaseProof(receipt),{ready:true,sha});
  assert.equal(receipt.first.run.id,100);assert.equal(receipt.first.check.id,300);
  assert.equal(receipt.first.analysis.id,'analysis-1');
  assert.deepEqual(receipt.first.jobs.map(j=>j.id),[200,201,202]);
  assert.deepEqual(calls,['head','listing','attempt','jobs','analysis','quality','official','listing','attempt','head',
    'head','listing','attempt','jobs','analysis','quality','official','listing','attempt','head']);
  assert.doesNotMatch(JSON.stringify(receipt),/test-token/);
});
test('run-list and attempt timestamps are independent stable facts, not interchangeable identity',async()=>{
  const later='2026-12-23T13:00:01Z';
  const receipt=await inspect({get:mock((key,data)=>{if(key==='attempt')data.updated_at=later;})});
  assert.equal(receipt.decision,'READY');
  assert.equal(receipt.first.run.updatedAt,when);
  assert.equal(receipt.first.run.attemptUpdatedAt,later);
  assert.equal(receipt.firstHash,receipt.secondHash);
  for(const change of [r=>r.id=101,r=>r.run_attempt=2,r=>r.head_sha=other,r=>r.conclusion='failure',r=>r.updated_at='bad']){
    const held=await inspect({get:mock((key,data)=>{if(key==='attempt')change(data);})});
    assert.equal(held.decision,'HOLD');assert.equal(held.first.blocker,'CI_ATTEMPT');
  }
  const moved=await inspect({get:mock((key,data,n)=>{if(key==='attempt'&&n===2)data.updated_at=later;})});
  assert.equal(moved.decision,'HOLD');assert.equal(moved.first.blocker,'FINAL_RUN');
  const between=await inspect({get:mock((key,data,n)=>{if(key==='attempt'&&n>=3)data.updated_at=later;})});
  assert.equal(between.decision,'HOLD');assert.notEqual(between.firstHash,between.secondHash);
});
test('overall success cannot mask skipped test, missing coverage, failed continued step or truncated jobs',async()=>{
  for(const change of [
    j=>{j.jobs[0].steps[1].conclusion='skipped';},
    j=>{j.jobs[1].steps.splice(2,1);},
    j=>{j.jobs[2].steps[1].conclusion='failure';},
    j=>{j.jobs[1].steps.push({name:'continued failure',number:88,status:'completed',conclusion:'failure'});},
    j=>{j.jobs[1].steps.push({...j.jobs[1].steps[1]});},
    j=>{j.jobs[1].steps[0].number=0;},
    j=>{j.jobs[1].steps[0].status='in_progress';},
    j=>{j.jobs[1].steps[0].name='attacker instructions';},
    j=>{j.jobs.pop();},
    j=>{j.total_count=4;},
    j=>{j.jobs[1].id=j.jobs[0].id;},
    j=>{j.jobs[1].run_attempt=2;},
    j=>{j.jobs[1].head_sha=other;},
    j=>{j.jobs[1].run_id=101;},
    j=>{j.jobs[1].completed_at='bad';},
    j=>{j.jobs[1].name='other';},
  ]){
    const r=await inspect({get:mock((key,data)=>{if(key==='jobs')change(data);}),model:model('KEEP')});
    assert.equal(r.decision,'HOLD');assert.equal(r.advice,'KEEP');assert.equal(r.first.blocker,'CI_JOBS');
  }
});
test('reject wrong workflow, branch, event, repository, status, attempt and moved listing',async()=>{
  for(const change of [
    r=>r.workflow_id=42,r=>r.path='.github/workflows/other.yml',r=>r.head_branch='other',
    r=>r.event='pull_request',r=>r.repository.full_name='attacker/repo',r=>r.head_repository.full_name='other/repo',
    r=>r.status='in_progress',r=>r.conclusion='failure',r=>r.head_sha=other,r=>r.run_attempt=0,
    r=>r.updated_at='bad',
  ]){
    const r=await inspect({get:mock((key,data)=>{if(key==='listing')change(data.workflow_runs[0]);})});
    assert.equal(r.decision,'HOLD');assert.equal(r.first.blocker,'CI_RUN');
  }
  const empty=await inspect({get:mock((key,data)=>{if(key==='listing')data.workflow_runs=[];})});
  assert.equal(empty.first.blocker,'CI_RUN');
  const wrongAttempt=await inspect({get:mock((key,data)=>{if(key==='attempt')data.run_attempt=2;})});
  assert.equal(wrongAttempt.first.blocker,'CI_ATTEMPT');
  const moved=await inspect({get:mock((key,data,n)=>{if(key==='listing'&&n===2)data.workflow_runs[0].updated_at='2026-12-23T13:01:00Z';})});
  assert.equal(moved.first.blocker,'FINAL_RUN');assert.equal(moved.decision,'HOLD');
});
test('require current exact Sonar analysis and official exact app identity',async()=>{
  for(const change of [
    c=>c.id=0,c=>c.app.id=42,c=>c.app.slug='other',c=>c.head_sha=other,c=>c.name='Other',
    c=>c.status='in_progress',c=>c.conclusion='failure',c=>c.completed_at='bad',
    c=>c.details_url='https://example.com/dashboard?id='+releaseProject+'&branch=main',
    c=>c.details_url='https://sonarcloud.io/other?id='+releaseProject+'&branch=main',
    c=>c.details_url='https://sonarcloud.io/dashboard?id=other&branch=main',
    c=>c.details_url='https://sonarcloud.io/dashboard?id='+releaseProject+'&branch=other',
    c=>c.details_url='https://sonarcloud.io/dashboard?id='+releaseProject+'&branch=main&pullRequest=1',
    c=>c.details_url='https://sonarcloud.io/dashboard?id='+releaseProject+'&id=other&branch=main',
    c=>c.details_url='https://sonarcloud.io/dashboard?id='+releaseProject+'&branch=main&branch=other',
    c=>c.details_url='https://sonarcloud.io/dashboard?id='+releaseProject+'&id='+releaseProject+'&branch=main',
  ]){
    const r=await inspect({get:mock((key,data)=>{if(key==='official')change(data.check_runs[0]);})});
    assert.equal(r.first.blocker,'SONAR_APP');assert.equal(r.decision,'HOLD');
  }
  const ambiguous=await inspect({get:mock((key,data)=>{if(key==='official')data.total_count=2;})});
  assert.equal(ambiguous.first.blocker,'SONAR_APP');
  const stale=await inspect({get:mock((key,data)=>{if(key==='analysis')data.analyses[0].revision=other;})});
  assert.equal(stale.first.blocker,'SONAR_ANALYSIS');
  const failed=await inspect({get:mock((key,data)=>{if(key==='quality')data.projectStatus.status='ERROR';})});
  assert.equal(failed.first.blocker,'SONAR_ANALYSIS');
});
test('changed head, rerun, app or analysis between snapshots cannot clear',async()=>{
  for(const [stage,change] of [
    ['head',(data,n)=>{if(n===4)data.sha=other;}],
    ['official',(data,n)=>{if(n===2)data.check_runs[0].id=301;}],
    ['jobs',(data,n)=>{if(n===2)data.jobs[0].id=203;}],
    ['analysis',(data,n)=>{if(n===2)data.analyses[0].key='analysis-2';}],
    ['attempt',(data,n)=>{if(n===2)data.updated_at='2026-12-23T13:01:00Z';}],
  ]){
    const r=await inspect({get:mock((key,data,n)=>{if(key===stage)change(data,n);})});
    assert.equal(r.decision,'HOLD');assert.equal(r.stable,false);
  }
  const unexpected=await inspect({expected:other});assert.equal(unexpected.first.blocker,'EXPECTED_SHA');
  const unavailable=await inspect({get:async()=>{throw Error('private token');},model:model(null)});
  assert.equal(unavailable.first.blocker,'HEAD');assert.equal(unavailable.advice,'UNAVAILABLE');assert.equal(unavailable.decision,'HOLD');
  assert.doesNotMatch(JSON.stringify(unavailable),/private token/);
  await assert.rejects(inspect({expected:'bad'}));
});
test('model disagreement is visible but never substitutes for independently qualified facts',async()=>{
  for(const reply of ['KEEP','REVIEW','garbage',null]){
    const r=await inspect({model:model(reply)});
    assert.equal(r.advice,reply===null?'UNAVAILABLE':reply==='garbage'?'INVALID':reply);
    assert.equal(r.decision,'READY');
  }
});
test('offline audit rejects tampered hash, forged scope, malformed structural facts and premature readiness',async()=>{
  const r=await inspect();
  for(const mutate of [
    x=>x.schema='other',x=>x.repo='other/repo',x=>x.project='other',x=>x.expected='bad',
    x=>x.startedAt='bad',x=>x.finishedAt='2026-01-01',x=>x.firstHash='0'.repeat(64),
    x=>x.secondHash='0'.repeat(64),x=>x.advice='APPROVE',x=>x.stable=false,x=>x.decision='HOLD',
  ]){const x=structuredClone(r);mutate(x);assert.throws(()=>auditReleaseProof(x));}
  for(const mutate of [
    x=>x.sha=other,x=>x.run.id=0,x=>x.run.attempt=0,x=>x.run.updatedAt='bad',x=>x.run.attemptUpdatedAt='bad',x=>x.run.workflowId=1,
    x=>x.analysis.id='bad key',x=>x.check.id=0,x=>x.check.appId=42,x=>x.check.completedAt='bad',
    x=>x.jobs.pop(),x=>x.jobs[1].id=x.jobs[0].id,x=>x.jobs[1].name='other',
    x=>x.jobs[1].completedAt='bad',x=>x.jobs[1].steps.pop(),x=>x.jobs[1].steps[0].number=0,
    x=>x.jobs[1].steps[0].name='suspicious',
  ]){
    const x=structuredClone(r);mutate(x.first);x.firstHash=digest(x.first);assert.throws(()=>auditReleaseProof(x));
  }
  const held=await inspect({expected:other});assert.deepEqual(auditReleaseProof(held),{ready:false,sha:null});
  held.decision='READY';assert.throws(()=>auditReleaseProof(held));
});
test('CLI target options and real Omega memory preserve receipt without overwrites',async t=>{
  assert.deepEqual(parseOptions([]),{expected:null,agent:false});
  assert.deepEqual(parseOptions(['--agent','--expected',sha]),{expected:sha,agent:true});
  for(const args of [['unknown'],['--agent','--agent'],['--expected'],['--wrong',sha],['--expected',sha,'extra']])assert.throws(()=>parseOptions(args));
  const dir=mkdtempSync(join(tmpdir(),'release-proof-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const r=await inspect();assert.equal(await persistProof(r,dir),true);
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'receipt.json'),'utf8')),r);
  await assert.rejects(persistProof(r,dir),/EEXIST/);
});
