import { githubReader, sonarCheck } from './github.mjs';
import { inspectGate, isRevision, validProject } from './sonar.mjs';
import { reviewCI } from './crew.mjs';

const validRepo = (s) => typeof s === 'string' && /^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/.test(s);
const validBranch = (s) => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(s);
const validWorkflow = (s) => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,90}\.ya?ml$/.test(s);
export function validatePortfolio(targets) {
  if (!Array.isArray(targets) || targets.length < 1 || targets.length > 5)
    throw new TypeError('Expected one to five explicit repositories');
  const seen = new Set();
  return targets.map((target) => {
    const { repo, branch, workflow, project } = target ?? {};
    if (!validRepo(repo) || !validBranch(branch) || !validWorkflow(workflow) ||
        (project !== undefined && !validProject(project)) || seen.has(repo.toLowerCase()))
      throw new TypeError('Invalid or duplicate public repository configuration');
    seen.add(repo.toLowerCase());
    return { repo, branch, workflow, project };
  });
}

async function readHead(read, branch) {
  const data = await read('/commits/' + branch);
  if (!isRevision(data?.sha)) throw new Error('Invalid revision');
  return data.sha;
}

function exactRun(data, sha, branch) {
  const run = data?.workflow_runs?.[0];
  if (run?.head_sha !== sha || run.head_branch !== branch || run.event !== 'push' ||
      !Number.isSafeInteger(run.id) || run.id < 1) return { ci: 'unknown' };
  const ci = run.status !== 'completed' ? 'pending' :
    ['success', 'cancelled'].includes(run.conclusion) ? run.conclusion :
    ['failure', 'timed_out', 'action_required', 'startup_failure', 'stale'].includes(run.conclusion) ? 'failure' : 'unknown';
  return { ci, ciRun: run.id };
}

async function ciEvidence(read, target, sha) {
  try {
    return exactRun(await read('/actions/workflows/' + target.workflow + '/runs', {
      branch: target.branch, event: 'push', head_sha: sha, per_page: '1',
    }), sha, target.branch);
  } catch {
    return { ci: 'unknown' };
  }
}

async function inspectTarget(target, model, get, token) {
  const { repo, branch, workflow, project } = target;
  // A repository-scoped token is used only for the explicitly pinned NightGuard project.
  const scopedToken = repo.toLowerCase() === 'upendra512/nightguard' ? token : undefined;
  const read = githubReader(repo, get, scopedToken);
  const row = { repo, branch, workflow, project, time: new Date().toISOString() };
  try {
    const sha = await readHead(read, branch);
    const ci = await ciEvidence(read, target, sha);
    const analysis = project ? await inspectGate(project, sha, get, branch) :
      { status: 'MISSING', detail: 'Sonar project not configured' };
    const opinion = await reviewCI(model, { conclusion: ci.ci, gate: analysis.status, changed: false });
    const app = ci.ci === 'success' && analysis.status === 'PASS' &&
      await sonarCheck({ repo, project, sha, get, branch, token: scopedToken });
    let stable = false;
    let recheckUnavailable = false;
    try { stable = await readHead(read, branch) === sha; } catch { recheckUnavailable = true; }
    const reasons = [];
    if (ci.ci !== 'success') reasons.push('CI ' + ci.ci);
    if (analysis.status !== 'PASS') reasons.push('Sonar ' + analysis.status);
    else if (!app) reasons.push('official Sonar check unavailable');
    if (!stable) reasons.push(recheckUnavailable ? 'head recheck unavailable' : 'revision moved');
    if (!['KEEP', 'REVIEW'].includes(opinion.advice)) reasons.push('reviewer ' + opinion.advice);
    return { ...row, sha, ...ci, gate: analysis.status, analysis, app, stable,
      advice: opinion.advice, decision: reasons.length ? 'REVIEW' : 'KEEP', reasons };
  } catch {
    return { ...row, stable: false, decision: 'REVIEW', reasons: ['source interrupted'] };
  }
}

// Serial model calls prevent a large repository from starving the local model.
// Each target is independent; failure in one never hides the other results.
export async function investigatePortfolio({ targets, model, get = fetch, token }) {
  const configured = validatePortfolio(targets);
  const rows = [];
  for (const target of configured) rows.push(await inspectTarget(target, model, get, token));
  return { schema: 'nightguard-portfolio-v1', scope: 'read-only public repositories',
    rows, reviewed: rows.length, kept: rows.filter((r) => r.decision === 'KEEP').length };
}
