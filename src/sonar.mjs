export function isRevision(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
}

export function validProject(project) {
  return typeof project === 'string' && /^[a-zA-Z0-9._:-]{1,180}$/.test(project);
}

async function query(get, route, params) {
  const url = new URL(route, 'https://sonarcloud.io/api/');
  url.search = new URLSearchParams(params);
  const response = await get(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Analysis unavailable');
  const data = await response.json();
  if (!data) throw new Error('Invalid response');
  return data;
}

function analysisProblem(data, revision) {
  if (data === null) return { status: 'MISSING', detail: 'project or branch not found' };
  if (!Array.isArray(data.analyses)) return { status: 'UNKNOWN', detail: 'invalid analysis list' };
  if (!data.analyses.length) return { status: 'MISSING', detail: 'no branch analysis yet' };
  const { revision: analyzed, key } = data.analyses[0] ?? {};
  if (!isRevision(analyzed)) return { status: 'UNKNOWN', detail: 'missing analysis SHA' };
  if (analyzed !== revision) return { status: 'STALE', analyzed };
  if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,180}$/.test(key)) {
    return { status: 'UNKNOWN', detail: 'invalid analysis ID' };
  }
}

// Keep the observed revision and the gate tied together even during a new push.
export async function inspectGate(project, revision, get = fetch, branch = 'main') {
  if (!validProject(project) || !isRevision(revision)) {
    throw new TypeError('Invalid SonarQube project or revision');
  }
  let detail = 'analysis lookup unavailable';
  try {
    const data = await query(get, 'project_analyses/search', { project, branch, ps: '1' });
    const problem = analysisProblem(data, revision);
    if (problem) return problem;
    const analysisId = data.analyses[0].key;
    detail = 'quality gate unavailable';
    const gate = await query(get, 'qualitygates/project_status', { analysisId });
    const status = gate?.projectStatus?.status;
    const evidence = { analyzed: revision, analysisId };
    if (status === 'OK') return { status: 'PASS', ...evidence };
    if (status === 'ERROR') return { status: 'FAIL', ...evidence };
    if (status === 'NONE') detail = 'quality gate not computed';
    return { status: 'UNKNOWN', detail, ...evidence };
  } catch {
    return { status: 'UNKNOWN', detail };
  }
}

export async function sonarGate(project, revision, get) {
  const { status, analysisId } = await inspectGate(project, revision, get);
  return analysisId && ['PASS', 'FAIL'].includes(status) ? { status, analysisId } : { status };
}

// Community-plan projects support pull-request analysis but not arbitrary
// branch analysis. Bind the PR result to its public commit and immutable PR
// identity, then reread it after the separate gate query.
export async function inspectPullGate(project, revision, branch, number, repo, get = fetch) {
  if (!validProject(project) || !isRevision(revision) || !Number.isSafeInteger(number) || number < 1)
    throw new TypeError('Invalid pull request analysis');
  const key = String(number);
  const lookup = async () => {
    const data = await query(get, 'project_pull_requests/list', { project });
    const matches = data?.pullRequests?.filter((row) => row.key === key);
    return matches?.length === 1 ? matches[0] : undefined;
  };
  const identity = (row) =>
    row?.branch === branch && row.base === 'main' && row.commit?.sha === revision &&
    row.url === 'https://github.com/' + repo + '/pull/' + key &&
    typeof row.pullRequestId === 'string' && /^[a-zA-Z0-9_-]{1,180}$/.test(row.pullRequestId) &&
    typeof row.analysisDate === 'string' && Number.isFinite(Date.parse(row.analysisDate));
  try {
    const before = await lookup();
    if (!identity(before)) return { status: 'STALE' };
    const result = await query(get, 'qualitygates/project_status', { projectKey: project, pullRequest: key });
    const after = await lookup();
    if (!identity(after) || before.pullRequestId !== after.pullRequestId ||
        before.analysisDate !== after.analysisDate || before.status?.qualityGateStatus !== after.status?.qualityGateStatus)
      return { status: 'STALE' };
    const evidence = { analyzed: revision, pullRequestId: before.pullRequestId, analysisDate: before.analysisDate };
    const status = result?.projectStatus?.status;
    if (status !== before.status?.qualityGateStatus) return { status: 'UNKNOWN', ...evidence };
    return { ...evidence, status: status === 'OK' ? 'PASS' : status === 'ERROR' ? 'FAIL' : 'UNKNOWN' };
  } catch {
    return { status: 'UNKNOWN' };
  }
}
