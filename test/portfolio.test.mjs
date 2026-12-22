import test from 'node:test';
import assert from 'node:assert/strict';
import { investigatePortfolio, validatePortfolio } from '../src/portfolio.mjs';
const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);
const target = {repo:'owner/repo',branch:'main',workflow:'tests.yml',project:'owner_repo'};
const model = (reply='REVIEW') => ({id:'test-model',supports:['text'],async generate(){return {content:reply}}});
function api({move=false, stale=false, fail=false, missingApp=false, outage=false}={}) {
  let heads=0;
  return async (input,opts)=>{
    const u=new URL(input);
    assert.equal(opts.redirect,'error');
    assert.ok(!opts.headers?.Authorization);
    if(u.hostname==='api.github.com'){
      if(u.pathname.endsWith('/commits/main')){
        if(outage && u.pathname.includes('/broken/'))throw Error('outage');
        return Response.json({sha:move && heads++ ? other : sha});
      }
      if(u.pathname.endsWith('/runs'))return Response.json({workflow_runs:[{id:2,head_sha:sha,head_branch:'main',event:'push',status:'completed',conclusion:fail?'failure':'success'}]});
      if(u.pathname.endsWith('/check-runs'))return Response.json({total_count:missingApp?0:1,check_runs:[{app:{id:12526,slug:'sonarqubecloud'},name:'SonarCloud Code Analysis',head_sha:sha,status:'completed',conclusion:'success',details_url:'https://sonarcloud.io/dashboard?id=owner_repo&branch=main'}]});
    }
    if(u.pathname.endsWith('/project_analyses/search'))return Response.json({analyses:[{revision:stale?other:sha,key:'analysis'}]});
    if(u.pathname.endsWith('/qualitygates/project_status'))return Response.json({projectStatus:{status:'OK'}});
    throw Error('unexpected route');
  };
}
test('portfolio requires explicit bounded, distinct targets and valid routes',()=>{
  assert.deepEqual(validatePortfolio([target]),[target]);
  for(const targets of [[],[target,target],[{...target,branch:'../x'}],[{...target,workflow:'x?foo.yml'}],[{...target,repo:'owner/..'}],[{...target,project:'https://other'}],Array(6).fill(target)])
    assert.throws(()=>validatePortfolio(targets));
});
test('actual Omega agent REVIEW is cleared only by exact CI, analysis and official app',async()=>{
  const result=await investigatePortfolio({targets:[target],model:model(),get:api()});
  assert.equal(result.kept,1);
  assert.deepEqual(result.rows[0].reasons,[]);
  assert.equal(result.rows[0].advice,'REVIEW');
  assert.equal(result.rows[0].ciRun,2);
  assert.equal(result.rows[0].analysis.analysisId,'analysis');
});
for(const [name,options,reason] of [['stale',{stale:true},'Sonar STALE'],['failed',{fail:true},'CI failure'],['moved',{move:true},'revision moved'],['missing official app',{missingApp:true},'official Sonar check unavailable']])
  test('portfolio holds '+name+' despite KEEP advice',async()=>{
    const result=await investigatePortfolio({targets:[target],model:model('KEEP'),get:api(options)});
    assert.equal(result.kept,0);assert.ok(result.rows[0].reasons.includes(reason));
  });
test('missing Sonar configuration is not a green check',async()=>{
  const result=await investigatePortfolio({targets:[{...target,project:undefined}],model:model('KEEP'),get:api()});
  assert.equal(result.rows[0].gate,'MISSING');assert.equal(result.kept,0);
});
test('one repo outage does not erase healthy repo',async()=>{
  const result=await investigatePortfolio({targets:[{...target,repo:'owner/broken'},target],model:model(),get:api({outage:true})});
  assert.equal(result.reviewed,2);assert.equal(result.kept,1);assert.equal(result.rows[0].decision,'REVIEW');
});
test('unknown model output never clears',async()=>{
  const result=await investigatePortfolio({targets:[target],model:model('invalid'),get:api()});
  assert.equal(result.kept,0);assert.ok(result.rows[0].reasons.includes('reviewer INVALID'));
});

test('NightGuard-scoped token never goes to external repository or Sonar', async()=>{
 const observed=[];
 const get=async(input,opts)=>{
  const u=new URL(input);observed.push([u.hostname,u.pathname,opts.headers?.Authorization]);
  if(u.pathname.endsWith('/commits/main'))return Response.json({sha});
  if(u.pathname.endsWith('/runs'))return Response.json({workflow_runs:[{id:2,head_sha:sha,head_branch:'main',event:'push',status:'completed',conclusion:'success'}]});
  if(u.pathname.endsWith('/project_analyses/search'))return Response.json({analyses:[{revision:sha,key:'analysis'}]});
  if(u.pathname.endsWith('/qualitygates/project_status'))return Response.json({projectStatus:{status:'ERROR'}});
  throw Error('unexpected path');
 };
 await investigatePortfolio({targets:[{...target,repo:'upendra512/NightGuard'},target],model:model(),get,token:'test-only-token'});
 assert.ok(observed.some(([host,path,auth])=>host==='api.github.com'&&path.includes('/upendra512/')&&auth==='Bearer test-only-token'));
 assert.ok(observed.filter(([host,path])=>host!=='api.github.com'||!path.includes('/upendra512/')).every(([, ,auth])=>!auth));
});
test('head recheck outage retains exact observed CI and analysis but holds approval',async()=>{
 const original=api();let reads=0;
 const get=async(input,opts)=>{
  if(new URL(input).pathname.endsWith('/commits/main') && ++reads===2)throw Error('unavailable');
  return original(input,opts);
 };
 const r=await investigatePortfolio({targets:[target],model:model(),get});
 assert.equal(r.rows[0].sha,sha);assert.equal(r.rows[0].ciRun,2);
 assert.equal(r.rows[0].gate,'PASS');assert.equal(r.rows[0].decision,'REVIEW');
 assert.deepEqual(r.rows[0].reasons,['head recheck unavailable']);
});
