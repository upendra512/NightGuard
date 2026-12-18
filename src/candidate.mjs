import { githubReader, sonarCheck } from './github.mjs';
import { inspectGate, isRevision, validProject } from './sonar.mjs';
import { authorize } from './policy.mjs';
import { reviewCI } from './crew.mjs';
import { digest } from './repair.mjs';
import { renderPatch } from './run.mjs';

// Require the exact root file, its mode, the parent and the full one-line edit.
export function matchesProposal(commit, expected, base, proposal) {
  if (
    !isRevision(expected) ||
    !isRevision(base) ||
    base === expected ||
    commit?.sha !== expected ||
    commit.parents?.length !== 1 ||
    commit.parents[0]?.sha !== base ||
    commit.files?.length !== 1
  )
    return false;
  if (
    !proposal ||
    authorize(proposal) !== 'PROPOSE' ||
    proposal.patchHash !== digest(renderPatch(proposal))
  )
    return false;
  const file = commit.files[0];
  return (
    file?.filename === proposal.file &&
    file.status === 'modified' &&
    file.additions === 1 &&
    file.deletions === 1 &&
    file.patch === '@@ -1 +1 @@\n-' + proposal.current + '\n+' + proposal.proposed
  );
}

function validBranch(branch) {
  return (
    typeof branch === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9_./-]{0,179}$/.test(branch) &&
    !branch.includes('..') &&
    !branch.includes('//') &&
    !branch.includes('/.') &&
    !branch.endsWith('/') &&
    branch !== 'main'
  );
}

async function branchHead(read, branch) {
  return (await read('/branches/' + branch)).commit?.sha;
}

async function candidateRun(read, branch, expected) {
  const runs = await read('/actions/workflows/tests.yml/runs', {
    branch,
    event: 'push',
    head_sha: expected,
    per_page: '1',
  });
  const ci = runs.workflow_runs?.[0];
  if (
    Number.isSafeInteger(ci?.id) &&
    ci.id > 0 &&
    ci.head_branch === branch &&
    ci.event === 'push' &&
    ci.head_sha === expected
  )
    return ci;
}

async function inspectChange(read, expected, base, proposal) {
  const commit = await read('/commits/' + expected);
  if (!matchesProposal(commit, expected, base, proposal)) return false;
  const tree = await read('/git/trees/' + expected);
  const pin = tree.tree?.find((entry) => entry.path === proposal.file);
  return (
    tree.truncated === false &&
    pin?.mode === '100644' &&
    pin.type === 'blob' &&
    isRevision(pin.sha) &&
    pin.sha === commit.files[0].sha
  );
}

export async function checkCandidate({
  repo,
  project,
  branch,
  expected,
  base,
  proposal,
  model,
  get = fetch,
  token,
}) {
  if (!validBranch(branch) || !isRevision(expected) || !isRevision(base) || !validProject(project))
    throw new TypeError('Invalid candidate request');
  const read = githubReader(repo, get, token);
  const hold = { ready: false, expected, base, branch };
  try {
    const before = await branchHead(read, branch);
    if (before !== expected) return { ...hold, reason: 'head mismatch' };
    if (!(await inspectChange(read, expected, base, proposal)))
      return { ...hold, reason: 'patch mismatch' };
    const ci = await candidateRun(read, branch, expected);
    const gate = await inspectGate(project, expected, get, branch);
    const conclusion =
      ci?.status === 'completed' && ci.conclusion === 'success' ? 'success' : 'unknown';
    const { advice } = await reviewCI(model, { conclusion, gate: gate.status, changed: false });
    const app =
      advice === 'REVIEW' &&
      conclusion === 'success' &&
      gate.status === 'PASS' &&
      (await sonarCheck({ repo, project, sha: expected, get, token, branch }));
    const after = await branchHead(read, branch);
    const ready =
      (advice === 'KEEP' || app) && assessCandidate({ expected, before, after, ci, gate });
    return {
      ...hold,
      ready,
      after,
      ci: ci?.conclusion ?? 'unknown',
      ciRun: ci?.id,
      gate,
      advice,
      app,
      reason: ready ? 'ready for human review' : 'check branch, CI, Sonar and reviewer',
    };
  } catch {
    return { ...hold, reason: 'candidate evidence unavailable' };
  }
}

// Reviewed from Tirion's gate draft. Agreement between two stale heads is insufficient.
export function assessCandidate({ expected, before, after, ci, gate }) {
  if (!isRevision(expected) || before !== expected || after !== expected) return false;
  if (ci?.head_sha !== expected || ci.status !== 'completed' || ci.conclusion !== 'success')
    return false;
  return (
    gate?.status === 'PASS' &&
    gate.analyzed === expected &&
    typeof gate.analysisId === 'string' &&
    /^[a-zA-Z0-9_-]{1,180}$/.test(gate.analysisId)
  );
}
