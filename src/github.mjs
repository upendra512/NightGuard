import { isRevision } from './sonar.mjs';

export function githubReader(repo, get, token) {
  if (
    typeof repo !== 'string' ||
    !/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/.test(repo)
  ) {
    throw new TypeError('Expected owner/repository');
  }
  if (token !== undefined && (typeof token !== 'string' || !/^[!-~]{1,512}$/.test(token))) {
    throw new TypeError('Expected a bounded GitHub token');
  }
  return async (path, params) => {
    const headers = { Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const url = new URL('https://api.github.com/repos/' + repo + path);
    if (params) url.search = new URLSearchParams(params);
    const response = await get(url, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error('GitHub unavailable');
    return response.json();
  };
}

export async function mainHead(repo, get = fetch, token) {
  const read = githubReader(repo, get, token);
  const { sha } = await read('/commits/main');
  if (!isRevision(sha)) throw new Error('Missing main revision');
  return sha;
}

export async function latest(repo, get = fetch, token) {
  const sha = await mainHead(repo, get, token);
  const read = githubReader(repo, get, token);
  const fallback = { sha, ci: 'unknown' };
  try {
    const data = await read('/actions/workflows/tests.yml/runs', {
      branch: 'main',
      event: 'push',
      head_sha: sha,
      per_page: '1',
    });
    const run = data.workflow_runs?.[0];
    if (run?.head_sha !== sha || run.head_branch !== 'main' || run.event !== 'push')
      return fallback;
    if (run.status !== 'completed') return { sha, ci: 'pending' };
    if (run.conclusion === 'success' || run.conclusion === 'cancelled')
      return { sha, ci: run.conclusion };
    if (
      ['failure', 'timed_out', 'action_required', 'startup_failure', 'stale'].includes(
        run.conclusion,
      )
    )
      return { sha, ci: 'failure' };
  } catch {
    // Keep the observed revision for SonarQube even if Actions is unavailable.
  }
  return fallback;
}

// Corroborate a conservative CI flag with the official app's completed check.
// A green check alone can never substitute for a revision-bound analysis.
export async function sonarCheck({ repo, project, sha, get = fetch, token, branch = 'main', pullRequest }) {
  if (!isRevision(sha)) return false;
  try {
    const read = githubReader(repo, get, token);
    const name = 'SonarCloud Code Analysis';
    const data = await read('/commits/' + (branch === 'main' ? 'main' : sha) + '/check-runs', {
      check_name: name,
      filter: 'latest',
    });
    if (data.total_count !== 1 || data.check_runs?.length !== 1) return false;
    const [check] = data.check_runs;
    const url = new URL(check.details_url);
    return (
      check.app?.id === 12526 &&
      check.app.slug === 'sonarqubecloud' &&
      check.name === name &&
      check.head_sha === sha &&
      check.status === 'completed' &&
      check.conclusion === 'success' &&
      url.origin === 'https://sonarcloud.io' &&
      url.searchParams.getAll('id').length === 1 &&
      url.searchParams.getAll(pullRequest === undefined ? 'branch' : 'pullRequest').length === 1 &&
      !url.searchParams.has(pullRequest === undefined ? 'pullRequest' : 'branch') &&
      url.searchParams.get('id') === project &&
      (pullRequest === undefined ? url.searchParams.get('branch') === branch :
        url.searchParams.get('pullRequest') === String(pullRequest))
    );
  } catch {
    return false;
  }
}
