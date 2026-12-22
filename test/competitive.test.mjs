import test from 'node:test';
import assert from 'node:assert/strict';
import {runPilot} from '../scripts/competitive.mjs';
import {spawnSync} from 'node:child_process';
const sha='a'.repeat(40);
const fake=(replies)=>({id:'controlled-pilot',supports:['text'],async generate(){const reply=replies.shift();if(reply===null)throw Error('outage');return {content:reply}}});
function api({outage=false,wrongHead=false}={}) {
  return async(input,opts)=>{
    const u=new URL(input);
    assert.equal(opts.redirect,'error');assert.ok(!opts.headers?.Authorization);
    if(u.pathname.endsWith('/commits/main')) {
      if(outage && u.pathname.includes('/nodejs/'))throw Error('source unavailable');
      return Response.json({sha});
    }
    if(u.pathname.endsWith('/runs'))return Response.json({workflow_runs:[{id:1,head_sha:wrongHead?'b'.repeat(40):sha,head_branch:'main',event:'push',status:'completed',conclusion:'success'}]});
    if(u.pathname.endsWith('/project_analyses/search'))return Response.json({analyses:[{revision:sha,key:'analysis-1'}]});
    if(u.pathname.endsWith('/qualitygates/project_status'))return Response.json({projectStatus:{status:'OK'}});
    if(u.pathname.endsWith('/check-runs'))return Response.json({total_count:1,check_runs:[{name:'SonarCloud Code Analysis',app:{id:12526,slug:'sonarqubecloud'},head_sha:sha,status:'completed',conclusion:'success',details_url:'https://sonarcloud.io/dashboard?id=upendra512_NightGuard&branch=main'}]});
    throw Error('unrecognized route');
  };
}
test('one controlled pilot exercises real Omega format and read-only portfolio with elapsed timing',async()=>{
 const receipts=[];const r=await runPilot({model:fake(['KEEP','REVIEW','KEEP']),get:api(),emit:x=>receipts.push(x)});
 assert.equal(r.passed,true);assert.equal(receipts.length,3);assert.equal(r.format.verdict,'PROPOSE');
 assert.equal(r.portfolio.kept,1);assert.ok(r.elapsedMs>=0);
 assert.deepEqual(r.guards,{belowMinimum:true,ambiguousBlocked:true,unchanged:true});
 assert.equal(r.portfolio.rows[1].gate,'MISSING');
});
test('pilot reports controlled provider failure and wrong CI SHA without false readiness',async()=>{
 const r=await runPilot({model:fake([null,'KEEP','KEEP']),get:api({wrongHead:true})});
 assert.equal(r.passed,false);assert.equal(r.format.advice,'UNAVAILABLE');assert.equal(r.format.patch,undefined);
 assert.equal(r.portfolio.kept,0);
});
test('external API interruption stays isolated and does not erase the primary receipt',async()=>{
 const r=await runPilot({model:fake(['KEEP','REVIEW']),get:api({outage:true})});
 assert.equal(r.passed,false);assert.equal(r.portfolio.kept,1);assert.equal(r.portfolio.rows[1].decision,'REVIEW');
 assert.deepEqual(r.portfolio.rows[1].reasons,['source interrupted']);
});
test('new CLI entry points reject missing and excess arguments instead of inference',()=>{
 for(const script of ['scripts/portfolio.mjs','scripts/pin-format.mjs']) {
  for(const args of [[],['x','y']]){
   const result=spawnSync(process.execPath,[script,...args],{encoding:'utf8'});
   assert.equal(result.status,1);assert.match(result.stderr,/(stopped|failed)/);
  }
 }
});
