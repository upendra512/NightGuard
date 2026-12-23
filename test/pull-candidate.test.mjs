import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCandidate } from '../src/candidate.mjs';
import { digest } from '../src/repair.mjs';
import { renderPatch } from '../src/run.mjs';

const expected = 'b'.repeat(40), base = 'a'.repeat(40), blob = 'c'.repeat(40);
const repo = 'team/repo', branch = 'fix/node', project = 'team_repo', pullRequest = 4;
const proposal = {file: '.nvmrc', current: '20.12.2', minimum: '22.18.0', proposed: '22.18.0'};
proposal.patchHash = digest(renderPatch(proposal));
const gate = {key:'4', branch, base:'main', commit:{sha:expected}, url:'https://github.com/team/repo/pull/4',
  pullRequestId:'uuid-1', analysisDate:'2026-12-21T12:00:00Z', status:{qualityGateStatus:'OK'}};
const pr = {number:4,state:'open',head:{sha:expected,ref:branch,repo:{full_name:repo}},base:{ref:'main',repo:{full_name:repo}}};
const app = {name:'SonarCloud Code Analysis',app:{id:12526,slug:'sonarqubecloud'},head_sha:expected,status:'completed',
  conclusion:'success',details_url:'https://sonarcloud.io/dashboard?id=team_repo&pullRequest=4'};
async function run(options={}) {
  let prReads=0, gateReads=0;
  const get = async (u, {headers}) => {
    const p=u.pathname;
    if (u.hostname==='sonarcloud.io') assert.equal(headers,undefined);
    if(p.endsWith('/branches/'+branch)) return Response.json({commit:{sha:expected}});
    if(p.endsWith('/pulls/4')) return Response.json(++prReads===2 && options.move ? {...pr, state:'closed'} : {...pr,...options.pr});
    if(p.endsWith('/commits/'+expected)) return Response.json({sha:expected,parents:[{sha:base}],files:[{filename:'.nvmrc',
      status:'modified',additions:1,deletions:1,sha:blob,patch:'@@ -1 +1 @@\n-20.12.2\n+22.18.0'}]});
    if(p.includes('/git/trees/')) return Response.json({truncated:false,tree:[{path:'.nvmrc',mode:'100644',type:'blob',sha:blob}]});
    if(p.endsWith('/runs')) return Response.json({workflow_runs:[{id:9,head_sha:expected,head_branch:branch,event:'push',status:'completed',conclusion:'success',...options.ci}]});
    if(p.endsWith('/project_pull_requests/list')) {
      if(options.offline) return new Response(null,{status:429});
      return Response.json({pullRequests:options.missing?[]:[{...gate,...options.gate,...(++gateReads===2?options.lateGate:{})}]});
    }
    if(p.endsWith('/qualitygates/project_status')) {
      assert.equal(u.searchParams.get('pullRequest'),'4');
      return Response.json({projectStatus:{status:options.status??'OK'}});
    }
    if(p.endsWith('/check-runs')) return Response.json({total_count:1,check_runs:[{...app,...options.app}]});
    throw Error('Unexpected request');
  };
  return checkCandidate({repo,project,branch,base,expected,proposal,pullRequest,get,token:'canary',
    model:{id:'controlled',supports:['text'],generate:async()=>{if(options.timeout)throw Error('private');return {content:options.advice??'KEEP'}}}});
}
test('free-plan PR verification requires exact Sonar commit, PR identity, gate and app',async()=>{
 const result=await run();assert.equal(result.ready,true);assert.equal(result.gate.pullRequestId,'uuid-1');assert.equal(result.gate.analysisId,undefined);
 assert.equal(result.pullRequest,4);assert.equal(result.app,true);
});
test('conservative reviewer may be reconciled with the same corroborated PR',async()=>assert.equal((await run({advice:'REVIEW'})).ready,true));
for(const [name,options] of Object.entries({
 'PR closed during read':{move:true},
 'wrong fork':{pr:{head:{...pr.head,repo:{full_name:'other/repo'}}}},
 'CI failed':{ci:{conclusion:'failure'}},
 'stale Sonar revision':{gate:{commit:{sha:base}}},
 'wrong base':{gate:{base:'other'}},
 'wrong URL':{gate:{url:'https://github.com/other/repo/pull/4'}},
 'missing PR':{missing:true}, 'rate limited':{offline:true},
 'new analysis during read':{lateGate:{analysisDate:'2026-12-21T12:01:00Z'}},
 'changed PR identity':{lateGate:{pullRequestId:'uuid-2'}},
 'disagreeing quality gate':{status:'ERROR'},
 'real failed gate':{status:'ERROR',gate:{status:{qualityGateStatus:'ERROR'}}},
 'missing gate':{gate:{status:{qualityGateStatus:'NONE'}},status:'NONE'},
 'wrong app':{app:{app:{id:1}}},'wrong PR check':{app:{details_url:'https://sonarcloud.io/dashboard?id=team_repo&pullRequest=5'}},
 'duplicate PR selector':{app:{details_url:'https://sonarcloud.io/dashboard?id=team_repo&pullRequest=4&pullRequest=5'}},
 'mixed PR and branch':{app:{details_url:'https://sonarcloud.io/dashboard?id=team_repo&pullRequest=4&branch=main'}},
 'stale app':{app:{head_sha:base}},'invalid model response':{advice:'invalid'},'provider outage':{timeout:true},
})) test('hold '+name,async()=>{const proof=await run(options);assert.equal(proof.ready,false);assert.doesNotMatch(JSON.stringify(proof),/canary|private/)});
test('reject bad PR number before requesting network',async()=>assert.rejects(checkCandidate({repo,project,branch,base,expected,proposal,pullRequest:0}),TypeError));
