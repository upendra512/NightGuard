export function isRevision(value) {
  return typeof value === 'string' && /^[0-9a-f]{40}$/.test(value);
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

export async function sonarGate(project, revision, get = fetch) {
  if (
    typeof project !== 'string' ||
    !/^[a-zA-Z0-9._:-]{1,180}$/.test(project) ||
    !isRevision(revision)
  ) {
    throw new TypeError('Invalid SonarQube project or revision');
  }
  try {
    const data = await query(get, 'project_analyses/search', { project, ps: '1' });
    if (data === null) return { status: 'MISSING' };
    if (!Array.isArray(data.analyses)) return { status: 'UNKNOWN' };
    if (data.analyses.length === 0) return { status: 'MISSING' };
    const { revision: analyzed, key: analysisId } = data.analyses[0];
    if (!isRevision(analyzed)) return { status: 'UNKNOWN' };
    if (analyzed !== revision) return { status: 'STALE' };
    if (typeof analysisId !== 'string' || !/^[a-zA-Z0-9_-]{1,180}$/.test(analysisId))
      return { status: 'UNKNOWN' };
    const gate = await query(get, 'qualitygates/project_status', { analysisId });
    const status = gate?.projectStatus?.status;
    if (status === 'OK') return { status: 'PASS', analysisId };
    if (status === 'ERROR') return { status: 'FAIL', analysisId };
  } catch {
    // Absence of evidence never grants approval.
  }
  return { status: 'UNKNOWN' };
}
