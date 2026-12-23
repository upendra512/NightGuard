import { createHash } from 'node:crypto';
import { githubReader } from './github.mjs';
import { inspectGate, isRevision } from './sonar.mjs';
import { reviewCI } from './crew.mjs';

export const releaseRepo = 'upendra512/NightGuard';
export const releaseProject = 'upendra512_NightGuard';
const workflowId = 458338465;
const jobRequirements = Object.freeze({
  'verify (22.18.0)': ['Verify repository runtime pin against its engine requirement',
    'Compatibility tests (Node 22)', 'Verify the original evidence and continuous shift duration'],
  'verify (24.x)': ['Verify repository runtime pin against its engine requirement',
    'Compatibility tests and native LCOV (Node 24)', 'Publish coverage',
    'Verify the original evidence and continuous shift duration'],
  sonarqube: ['Require LCOV report', 'Analyze and enforce quality gate'],
});
const jobNames = Object.keys(jobRequirements);
const blockers = ['HEAD','EXPECTED_SHA','CI_RUN','CI_ATTEMPT','CI_JOBS','SONAR_ANALYSIS','SONAR_APP','FINAL_RUN','FINAL_HEAD'];
const positive = value => Number.isSafeInteger(value) && value > 0;
const time = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const completed = row => row?.status === 'completed' && row.conclusion === 'success';
const isAnalysisId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,180}$/.test(value);
const sameRepo = row => row?.full_name === releaseRepo;

function runIdentity(raw, sha) {
  if (!positive(raw?.id) || !positive(raw.run_attempt) || raw.workflow_id !== workflowId ||
      raw.path !== '.github/workflows/tests.yml' || raw.head_sha !== sha ||
      raw.head_branch !== 'main' || raw.event !== 'push' || !completed(raw) ||
      !sameRepo(raw.repository) || !sameRepo(raw.head_repository) || !time(raw.updated_at))
    throw Error('Unqualified workflow identity');
  return {id:raw.id,attempt:raw.run_attempt,updatedAt:raw.updated_at,workflowId};
}
function jobIdentity(raw, sha, run, name) {
  if (!positive(raw?.id) || raw.run_id !== run.id || raw.run_attempt !== run.attempt ||
      raw.head_sha !== sha || raw.name !== name || !completed(raw) ||
      !Array.isArray(raw.steps) || raw.steps.length > 100 || !time(raw.completed_at))
    throw Error('Unqualified job identity');
  // Even a continued-on-error failed step prevents release qualification.
  const numbers = new Set();
  for (const step of raw.steps) {
    if (!positive(step.number) || numbers.has(step.number) || step.status !== 'completed' ||
        !['success','skipped','neutral'].includes(step.conclusion)) throw Error('Unqualified step');
    numbers.add(step.number);
  }
  const steps = jobRequirements[name].map(required => {
    const matches = raw.steps.filter(step => step.name === required);
    if (matches.length !== 1 || !completed(matches[0])) throw Error('Missing required successful step');
    return {name:required,number:matches[0].number};
  });
  return {name,id:raw.id,completedAt:raw.completed_at,steps};
}
function normalizeJobs(raw, sha, run) {
  if (raw?.total_count !== jobNames.length || !Array.isArray(raw.jobs) ||
      raw.jobs.length !== jobNames.length || new Set(raw.jobs.map(job=>job.id)).size !== jobNames.length)
    throw Error('Unexpected or truncated job set');
  return jobNames.map(name => jobIdentity(raw.jobs.find(job=>job.name===name),sha,run,name));
}

function officialIdentity(raw, sha) {
  if (raw?.total_count !== 1 || !Array.isArray(raw.check_runs) || raw.check_runs.length !== 1)
    throw Error('Missing or ambiguous official check');
  const c=raw.check_runs[0];
  const url=new URL(c.details_url);
  if (!positive(c.id) || c.app?.id !== 12526 || c.app.slug !== 'sonarqubecloud' ||
      c.name !== 'SonarCloud Code Analysis' || c.head_sha !== sha || !completed(c) ||
      !time(c.completed_at) || url.origin !== 'https://sonarcloud.io' || url.pathname !== '/dashboard' ||
      url.searchParams.getAll('id').length !== 1 || url.searchParams.getAll('branch').length !== 1 ||
      url.searchParams.get('id') !== releaseProject || url.searchParams.get('branch') !== 'main' ||
      url.searchParams.has('pullRequest')) throw Error('Wrong official check');
  return {id:c.id,completedAt:c.completed_at,appId:12526};
}

// A complete snapshot is tied to one exact main SHA, current workflow attempt,
// all required successful steps, the Sonar analysis ID and its official app.
async function snapshot({get,token,expected}) {
  const read=githubReader(releaseRepo,get,token);
  let stage='HEAD';
  let sha;
  try {
    const head=await read('/commits/main');
    if (!isRevision(head?.sha)) throw Error('Unknown main');
    sha=head.sha;
    stage='EXPECTED_SHA';
    if (expected && sha!==expected) throw Error('Main revision differs');
    stage='CI_RUN';
    const listing=async()=>{
      const listed=await read('/actions/workflows/tests.yml/runs',
        {branch:'main',event:'push',head_sha:sha,per_page:'1'});
      if (!Array.isArray(listed.workflow_runs) || listed.workflow_runs.length!==1) throw Error('Missing workflow');
      return runIdentity(listed.workflow_runs[0],sha);
    };
    const run=await listing();
    stage='CI_ATTEMPT';
    const path='/actions/runs/'+run.id+'/attempts/'+run.attempt;
    const exact=runIdentity(await read(path),sha);
    // The list and attempt APIs may update their metadata independently.
    // Validate the same immutable identity (and independently successful state)
    // on both endpoints, then preserve and recheck each timestamp separately.
    if (run.id!==exact.id || run.attempt!==exact.attempt) throw Error('Attempt moved');
    stage='CI_JOBS';
    const jobs=normalizeJobs(await read(path+'/jobs',{per_page:'100'}),sha,run);
    stage='SONAR_ANALYSIS';
    const analysis=await inspectGate(releaseProject,sha,get);
    if (analysis.status!=='PASS' || analysis.analyzed!==sha || !isAnalysisId(analysis.analysisId))
      throw Error('Unqualified analysis');
    stage='SONAR_APP';
    const check=officialIdentity(await read('/commits/'+sha+'/check-runs',
      {check_name:'SonarCloud Code Analysis',filter:'latest'}),sha);
    stage='FINAL_RUN';
    if (JSON.stringify(await listing())!==JSON.stringify(run) ||
        JSON.stringify(runIdentity(await read(path),sha))!==JSON.stringify(exact))
      throw Error('Workflow or attempt moved');
    stage='FINAL_HEAD';
    if ((await read('/commits/main'))?.sha!==sha) throw Error('Main moved');
    return {status:'PROVEN',sha,run:{...run,attemptUpdatedAt:exact.updatedAt},jobs,analysis:{id:analysis.analysisId},check};
  } catch {
    return {status:'HOLD',...(sha ? {sha}:{}),blocker:stage};
  }
}

function proven(value, expected) {
  if (value?.status !== 'PROVEN' || !isRevision(value.sha) ||
      (expected!==null && value.sha!==expected) || !positive(value.run?.id) ||
      !positive(value.run?.attempt) || !time(value.run?.updatedAt) ||
      (value.run.attemptUpdatedAt!==undefined && !time(value.run.attemptUpdatedAt)) ||
      value.run?.workflowId!==workflowId || !isAnalysisId(value.analysis?.id) ||
      !positive(value.check?.id) || value.check?.appId!==12526 || !time(value.check?.completedAt) ||
      !Array.isArray(value.jobs) || value.jobs.length!==jobNames.length ||
      new Set(value.jobs.map(j=>j.id)).size!==jobNames.length) return false;
  return value.jobs.every((job,i)=>job.name===jobNames[i] && positive(job.id) &&
    time(job.completedAt) && Array.isArray(job.steps) &&
    job.steps.length===jobRequirements[job.name].length &&
    new Set(job.steps.map(s=>s.number)).size===job.steps.length &&
    job.steps.every((s,k)=>s.name===jobRequirements[job.name][k]&&positive(s.number)));
}
function validSnapshot(value,expected) {
  return proven(value,expected) || (value?.status==='HOLD' && blockers.includes(value.blocker) &&
    (value.sha===undefined || isRevision(value.sha)));
}

// Offline validation detects receipt corruption, not authenticity: rerun the
// network verifier before making a release decision from an old receipt.
export function auditReleaseProof(receipt) {
  const {expected,first,second,firstHash,secondHash,advice,stable,decision}=receipt;
  if (receipt.schema!=='nightguard-release-v1' || receipt.repo!==releaseRepo ||
      receipt.project!==releaseProject || (expected!==null&&!isRevision(expected)) ||
      !time(receipt.startedAt) || !time(receipt.finishedAt) ||
      Date.parse(receipt.finishedAt)<Date.parse(receipt.startedAt) ||
      !validSnapshot(first,expected) || !validSnapshot(second,expected) ||
      firstHash!==hash(first) || secondHash!==hash(second) ||
      !['NOT_REQUESTED','KEEP','REVIEW','INVALID','UNAVAILABLE'].includes(advice))
    throw Error('Invalid release receipt');
  const exact=proven(first,expected)&&proven(second,expected)&&firstHash===secondHash;
  if (stable!==exact || decision!==(exact?'READY':'HOLD')) throw Error('Inconsistent release decision');
  return {ready:exact,sha:exact?first.sha:null};
}

export async function qualifyRelease({get=fetch,token,expected=null,model}={}) {
  if (expected!==null&&!isRevision(expected)) throw Error('Expected exact main SHA');
  const startedAt=new Date().toISOString();
  const first=await snapshot({get,token,expected});
  // Agent opinion is independent of factual readiness; it cannot override
  // any missing job, failed gate, or changed source.
  const advice=model ? (await reviewCI(model,{conclusion:first.status==='PROVEN'?'success':'unknown',
    gate:first.status==='PROVEN'?'PASS':'UNKNOWN',changed:false})).advice : 'NOT_REQUESTED';
  const second=await snapshot({get,token,expected});
  const firstHash=hash(first),secondHash=hash(second);
  const stable=proven(first,expected)&&proven(second,expected)&&firstHash===secondHash;
  const receipt={schema:'nightguard-release-v1',repo:releaseRepo,project:releaseProject,expected,
    startedAt,finishedAt:new Date().toISOString(),first,second,firstHash,secondHash,advice,stable,
    decision:stable?'READY':'HOLD'};
  auditReleaseProof(receipt);
  return receipt;
}
