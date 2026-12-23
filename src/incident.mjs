import { githubReader } from './github.mjs';
import { isRevision } from './sonar.mjs';
import { createHash } from 'node:crypto';
import { runAgent } from '@future-agi/omega-sdk';

const digest = value => createHash('sha256').update(value).digest('hex');
export const categories = Object.freeze(['PIN','TEST','QUALITY','AGENT','ARTIFACT','SETUP','OTHER','MULTIPLE','WAIT','NO_FAILURE']);
const actions = Object.freeze({
  PIN: 'Inspect the runtime requirement and exact pin; rehearse a bounded candidate before CI.',
  TEST: 'Inspect the failed job and reproduce the failing tests on the exact revision.',
  QUALITY: 'Inspect the official same-revision quality analysis and failed condition; do not waive the gate.',
  AGENT: 'Inspect the held agent and verifier receipts; do not retry merely to obtain approval.',
  ARTIFACT: 'Inspect the artifact production/upload stage and retain the original failed attempt.',
  SETUP: 'Inspect dependency or runner setup; retry only after confirming a transient failure.',
  OTHER: 'Inspect the exact failed job and its logs; no reliable stage-specific diagnosis.',
  MULTIPLE: 'Inspect each distinct failed stage; do not treat a single repair as sufficient.',
  WAIT: 'Wait for this exact attempt to finish and recheck its identity.',
  NO_FAILURE: 'The attempt completed successfully; verify the exact CI and Sonar evidence separately before release.',
});
const stepKinds = new Map([
  ['Verify repository runtime pin against its engine requirement','PIN'],
  ['Compatibility tests (Node 22)','TEST'],
  ['Compatibility tests and native LCOV (Node 24)','TEST'],
  ['Analyze and enforce quality gate','QUALITY'],
  ['Blind independent reviewer panel and exhaustive real Python test matrix','AGENT'],
  ['Real source diagnosis, repair, test and review','AGENT'],
  ['Publish coverage','ARTIFACT'],
  ['Require LCOV report','ARTIFACT'],
  ['Preserve exact timestamped observations','ARTIFACT'],
  ['Preserve all stage receipts','ARTIFACT'],
  ['Set up job','SETUP'],
  ['Run npm ci --ignore-scripts --no-audit --no-fund','SETUP'],
]);
const statuses = ['queued','in_progress','completed','waiting','pending','requested'];
const conclusions = ['success','failure','cancelled','timed_out','action_required','startup_failure','stale','skipped','neutral'];

function positive(value) { return Number.isSafeInteger(value) && value > 0; }
export function validateIncident({repo,run,attempt}) {
  if (typeof repo !== 'string' || !/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/.test(repo) ||
      !positive(run) || !positive(attempt) || attempt > 1000)
    throw Error('Expected explicit public repository, numeric run and attempt');
  return {repo,run,attempt};
}
function validStatus(status, conclusion) {
  return statuses.includes(status) && (status === 'completed' ? conclusions.includes(conclusion) : conclusion === null);
}
function readRun(raw, target) {
  if (raw?.id !== target.run || raw.run_attempt !== target.attempt ||
      raw.repository?.full_name?.toLowerCase() !== target.repo.toLowerCase() ||
      !isRevision(raw.head_sha) || !validStatus(raw.status,raw.conclusion) ||
      typeof raw.updated_at !== 'string' || !Number.isFinite(Date.parse(raw.updated_at)))
    throw Error('Mismatched or incomplete run attempt');
  return {sha:raw.head_sha,status:raw.status,conclusion:raw.conclusion,updatedAt:raw.updated_at};
}
function readJob(job, target, run) {
  if (!positive(job?.id) || job.run_id !== target.run || job.run_attempt !== target.attempt ||
      job.head_sha !== run.sha || !validStatus(job.status,job.conclusion) ||
      !Array.isArray(job.steps) || job.steps.length > 100 ||
      (run.status === 'completed' && job.status !== 'completed'))
    throw Error('Mismatched or incomplete job');
  const numbers = new Set();
  const failed = [];
  for (const step of job.steps) {
    if (!positive(step?.number) || numbers.has(step.number) || !validStatus(step.status,step.conclusion) ||
        typeof step.name !== 'string' || (job.status === 'completed' && step.status !== 'completed'))
      throw Error('Invalid step metadata');
    numbers.add(step.number);
    if (step.conclusion !== null && !['success','skipped','neutral'].includes(step.conclusion))
      failed.push({number:step.number,hint:stepKinds.get(step.name) ?? 'OTHER'});
  }
  // A job can fail before GitHub reports a step, or contain a failed step with
  // continue-on-error. Neither is a clean observed-success receipt.
  if (!failed.length && job.status === 'completed' && !['success','skipped','neutral'].includes(job.conclusion))
    failed.push({number:null,hint:'OTHER'});
  return {id:job.id,status:job.status,conclusion:job.conclusion,failed};
}
export function normalizeReceipt(rawRun, rawJobs, target) {
  const run = readRun(rawRun,target);
  if (!Array.isArray(rawJobs?.jobs) || rawJobs.jobs.length > 32 ||
      rawJobs.total_count !== rawJobs.jobs.length || (run.status === 'completed' && !rawJobs.jobs.length))
    throw Error('Job listing too large, truncated or empty');
  const jobs = rawJobs.jobs.map(job=>readJob(job,target,run)).sort((a,b)=>a.id-b.id);
  if (new Set(jobs.map(job=>job.id)).size !== jobs.length) throw Error('Duplicate job identity');
  return {...target,...run,jobs};
}
export function classifyIncident(receipt) {
  if (receipt.status !== 'completed') return 'WAIT';
  const hints = [...new Set(receipt.jobs.flatMap(job=>job.failed.map(step=>step.hint)))];
  if (hints.length > 1) return 'MULTIPLE';
  if (hints.length === 1) return hints[0];
  return receipt.conclusion === 'success' && receipt.jobs.some(job=>job.conclusion === 'success')
    ? 'NO_FAILURE' : 'OTHER';
}

async function retrieve(target, get, token) {
  const read = githubReader(target.repo,get,target.repo.toLowerCase()==='upendra512/nightguard'?token:undefined);
  const path = '/actions/runs/'+target.run+'/attempts/'+target.attempt;
  const rawRun = await read(path);
  const rawJobs = await read(path+'/jobs',{per_page:'100'});
  return normalizeReceipt(rawRun,rawJobs,target);
}
async function routeAdvice(model, receipt) {
  const hints = receipt.jobs.flatMap(job=>job.failed.map(step=>step.hint));
  const unique = categories.filter(hint=>hints.includes(hint));
  const prompt = 'Classify a CI attempt using ONLY these normalized facts. ' +
    'If not completed choose WAIT. If multiple distinct failed-stage hints choose MULTIPLE. ' +
    'If one hint choose that exact hint. If no hints and run successful with at least one successful job choose NO_FAILURE. Otherwise OTHER. ' +
    'Allowed: '+categories.join(',')+'. Status='+receipt.status+'. Conclusion='+String(receipt.conclusion)+
    '. Successful jobs='+receipt.jobs.filter(job=>job.conclusion==='success').length+
    '. Distinct failed-stage hints='+ (unique.join(',')||'none') +'. Return one category.';
  try {
    const response = await runAgent({name:'CI incident routing',instructions:'Return one allowed routing label; no tools.',model:model.id,tools:[]},prompt,{providers:[model]});
    return categories.includes(response.content)?response.content:'INVALID';
  } catch { return 'UNAVAILABLE'; }
}

// Closed taxonomy for advice. Neither model opinion nor a historical successful
// attempt establishes current release readiness. No write capability exists.
export async function investigateIncident({target,model,get=fetch,token}) {
  target = validateIncident(target);
  let evidence;
  try { evidence = await retrieve(target,get,token); }
  catch { return {schema:'nightguard-incident-v1',target,stable:false,category:'OTHER',advice:'NOT_RUN',decision:'REVIEW',action:'Run or job evidence unavailable/mismatched; inspect the source.'}; }
  const category = classifyIncident(evidence);
  const advice = await routeAdvice(model,evidence);
  const evidenceHash = digest(JSON.stringify(evidence));
  let stable = false;
  try { stable = digest(JSON.stringify(await retrieve(target,get,token)))===evidenceHash; }
  catch { /* Keep original observed facts but do not clear an uncertain attempt. */ }
  return {
    schema:'nightguard-incident-v1',target,evidence,evidenceHash,category,advice,stable,
    decision:category==='NO_FAILURE' && advice===category && stable?'OBSERVED_SUCCESS':'REVIEW',
    action:stable?actions[category]:'Attempt changed or could not be rechecked; inspect before acting.',
  };
}

// Offline audit validates the closed receipt, not the authenticity of an
// arbitrary external journal. Source corroboration is a separate operation.
export function auditIncidentReport(result) {
  const target = validateIncident(result.target);
  const fail = () => { throw Error('Incident receipt failed validation'); };
  if (result.schema !== 'nightguard-incident-v1' || typeof result.stable !== 'boolean' ||
      !categories.includes(result.category)) fail();
  const e = result.evidence;
  if (e === undefined) {
    if (result.evidenceHash !== undefined || result.stable || result.category !== 'OTHER' ||
        result.advice !== 'NOT_RUN' || result.decision !== 'REVIEW' ||
        result.action !== 'Run or job evidence unavailable/mismatched; inspect the source.') fail();
    return target;
  }
  if (e.repo !== target.repo || e.run !== target.run || e.attempt !== target.attempt ||
      !isRevision(e.sha) || !validStatus(e.status,e.conclusion) ||
      typeof e.updatedAt !== 'string' || !Number.isFinite(Date.parse(e.updatedAt)) ||
      !Array.isArray(e.jobs) || e.jobs.length > 32 || (e.status === 'completed' && !e.jobs.length)) fail();
  const ids = new Set();
  for (const j of e.jobs) {
    if (!positive(j.id) || ids.has(j.id) || !validStatus(j.status,j.conclusion) ||
        (e.status === 'completed' && j.status !== 'completed') ||
        !Array.isArray(j.failed) || j.failed.length > 100) fail();
    ids.add(j.id);
    const numbers = new Set();
    for (const s of j.failed) {
      if ((!positive(s.number) && !(s.number === null && s.hint === 'OTHER' && j.failed.length === 1)) ||
          numbers.has(s.number) || !['PIN','TEST','QUALITY','AGENT','ARTIFACT','SETUP','OTHER'].includes(s.hint)) fail();
      numbers.add(s.number);
    }
    if (j.status === 'completed' && !['success','skipped','neutral'].includes(j.conclusion) && !j.failed.length) fail();
  }
  if (result.evidenceHash !== digest(JSON.stringify(e)) || result.category !== classifyIncident(e) ||
      ![...categories,'INVALID','UNAVAILABLE'].includes(result.advice)) fail();
  const expected = result.stable && result.category === 'NO_FAILURE' && result.advice === result.category
    ? 'OBSERVED_SUCCESS' : 'REVIEW';
  if (result.decision !== expected ||
      result.action !== (result.stable ? actions[result.category] : 'Attempt changed or could not be rechecked; inspect before acting.')) fail();
  return target;
}

export function auditIncidentJournal(rows, targets) {
  if (!Array.isArray(rows) || rows.length !== targets.length+1 ||
      rows.some((r,i)=>typeof r.time !== 'string' || !Number.isFinite(Date.parse(r.time)) ||
      (i > 0 && Date.parse(r.time) < Date.parse(rows[i-1].time)))) throw Error('Incomplete incident journal');
  const results = rows.slice(0,-1).map((r,i)=>{
    if (r.stage !== 'incident') throw Error('Missing incident event');
    const target = auditIncidentReport(r.result);
    if (JSON.stringify(target) !== JSON.stringify(targets[i])) throw Error('Unexpected incident target');
    return r.result;
  });
  const summary = rows.at(-1);
  const expected = {stable:results.filter(r=>r.stable).length,matched:results.filter(r=>r.category===r.advice).length,
    reviewed:results.filter(r=>r.decision==='REVIEW').length,total:results.length};
  if (summary.stage !== 'summary' || typeof summary.recalled !== 'boolean' ||
      Object.entries(expected).some(([key,value])=>summary[key]!==value)) throw Error('Inconsistent incident summary');
  return {...expected,recalled:summary.recalled};
}
