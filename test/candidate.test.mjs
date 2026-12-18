import test from 'node:test';
import assert from 'node:assert/strict';
import { checkCandidate, matchesProposal } from '../src/candidate.mjs';
import { digest } from '../src/repair.mjs';
import { renderPatch } from '../src/run.mjs';

const expected = 'b'.repeat(40);
const base = 'a'.repeat(40);
const blob = 'c'.repeat(40);
const branch = 'fix/node';
const project = 'team_repo';
const repo = 'team/repo';
const proposal = { file: '.nvmrc', current: '20.12.2', minimum: '22.18.0', proposed: '22.18.0' };
proposal.patchHash = digest(renderPatch(proposal));
const change = {
  filename: proposal.file,
  sha: blob,
  status: 'modified',
  additions: 1,
  deletions: 1,
  patch: '@@ -1 +1 @@\n-20.12.2\n+22.18.0',
};
const commit = { sha: expected, parents: [{ sha: base }], files: [change] };
const ci = {
  id: 12345,
  head_sha: expected,
  head_branch: branch,
  event: 'push',
  status: 'completed',
  conclusion: 'success',
};
const check = {
  app: { id: 12526, slug: 'sonarqubecloud' },
  name: 'SonarCloud Code Analysis',
  head_sha: expected,
  status: 'completed',
  conclusion: 'success',
  details_url: 'https://sonarcloud.io/summary/overall?id=team_repo&branch=fix%2Fnode',
};

async function replay(options = {}) {
  let reads = 0;
  const calls = [];
  async function get(url, { headers }) {
    calls.push([url, headers]);
    const p = url.pathname;
    const data = (body) => Response.json(body);
    if (options.offline === p.split('/').at(-1)) return new Response(null, { status: 429 });
    if (p.includes('/branches/'))
      return data({
        commit: { sha: (++reads === 1 ? options.before : options.after) ?? expected },
      });
    if (p.endsWith('/check-runs'))
      return data({ total_count: 1, check_runs: [{ ...check, ...options.check }] });
    if (p.includes('/commits/')) return data(options.commit ?? commit);
    if (p.includes('/git/trees/'))
      return data({
        truncated: false,
        tree: [{ type: 'blob', mode: '100644', sha: blob, path: proposal.file, ...options.entry }],
      });
    if (p.endsWith('/runs')) return data({ workflow_runs: [{ ...ci, ...options.ci }] });
    if (p.endsWith('/search'))
      return data({ analyses: [{ revision: options.analyzed ?? expected, key: 'scan-2' }] });
    if (p.endsWith('/project_status'))
      return data({ projectStatus: { status: options.status ?? 'OK' } });
    throw new Error('Unexpected route');
  }
  const model = {
    id: 'unit',
    supports: ['text'],
    async generate() {
      if (options.providerDown) throw new Error('sensitive');
      return { content: options.advice ?? 'KEEP' };
    },
  };
  const proof = await checkCandidate({
    repo,
    branch,
    base,
    project,
    expected,
    proposal,
    model,
    get,
    token: 'canary',
  });
  return { proof, calls };
}

test('candidate proof binds the file to branch head, CI push and Sonar analysis', async () => {
  const { proof, calls } = await replay();
  assert.ok(proof.ready);
  assert.equal(proof.ciRun, 12345);
  assert.ok(calls[0][0].pathname.endsWith('/branches/fix/node'));
  assert.equal(proof.gate.analysisId, 'scan-2');
  const sonar = calls.filter(([u]) => u.hostname === 'sonarcloud.io');
  assert.equal(sonar.length, 2);
  assert.ok(sonar.every(([, headers]) => !headers));
  assert.equal(sonar[0][0].searchParams.get('branch'), branch);
  assert.equal(sonar[1][0].searchParams.get('analysisId'), 'scan-2');
  assert.equal(calls.at(-1)[0].href, calls[0][0].href);
  assert.equal(
    calls.find(([url]) => url.pathname.endsWith('/runs'))[0].searchParams.get('head_sha'),
    expected,
  );
});

test('a conservative candidate response requires the matching Sonar app', async () => {
  const { proof, calls } = await replay({ advice: 'REVIEW' });
  assert.ok(proof.ready && proof.app);
  assert.ok(calls.some(([u]) => u.pathname.endsWith('/' + expected + '/check-runs')));
});

for (const [reason, options] of Object.entries({
  'unrelated branch tip': { before: base },
  'a late push': { after: base },
  'CI tested base': { ci: { head_sha: base } },
  'CI tested another branch': { ci: { head_branch: 'main' } },
  'CI for a pull request merge': { ci: { event: 'pull_request' } },
  'still running': { ci: { status: 'in_progress' } },
  'missing run id': { ci: { id: null } },
  'failed tests': { ci: { conclusion: 'failure' } },
  'Sonar tested base': { analyzed: base },
  'failing Sonar': { status: 'ERROR' },
  'no gate': { status: 'NONE' },
  'GitHub rate limit': { offline: 'runs' },
  'Sonar rate limit': { offline: 'search' },
  'symlink candidate': { entry: { mode: '120000' } },
  'mismatched blob': { entry: { sha: base } },
  'invalid answer': { advice: 'Sure!' },
  'provider outage': { providerDown: true },
  'foreign app': { advice: 'REVIEW', check: { app: { id: 1 } } },
  'stale check': { advice: 'REVIEW', check: { head_sha: base } },
  'wrong project': {
    advice: 'REVIEW',
    check: { details_url: 'https://sonarcloud.io/?id=other&branch=fix%2Fnode' },
  },
  'main result': {
    advice: 'REVIEW',
    check: { details_url: 'https://sonarcloud.io/?id=team_repo&branch=main' },
  },
})) {
  test('hold for ' + reason, async () => {
    const { proof } = await replay(options);
    assert.equal(proof.ready, false);
    assert.doesNotMatch(JSON.stringify(proof), /canary|sensitive/);
  });
}
for (const [reason, mutation] of Object.entries({
  'different parent': { parents: [{ sha: blob }] },
  merge: { parents: [{ sha: base }, { sha: blob }] },
  'missing patch': { files: [{ ...change, patch: undefined }] },
  'extra file': { files: [change, change] },
  'additional line': { files: [{ ...change, patch: change.patch + '\n+extra' }] },
  'renamed pin': { files: [{ ...change, status: 'renamed' }] },
  'workflow edit': { files: [{ ...change, filename: '.github/workflows/tests.yml' }] },
})) {
  test('refuse ' + reason, () =>
    assert.equal(matchesProposal({ ...commit, ...mutation }, expected, base, proposal), false),
  );
}
test('tampered proposal digest cannot authorize a candidate', () => {
  assert.equal(matchesProposal(commit, expected, base, { ...proposal, patchHash: 'bad' }), false);
});
test('reject unsafe branch names before network access', async () => {
  for (const name of ['main', '../main', 'a//b', 'fix?branch=main', '/branch', 'branch/']) {
    await assert.rejects(
      checkCandidate({ branch: name, repo, base, expected, project, proposal }),
      TypeError,
    );
  }
});

import { assessCandidate } from '../src/candidate.mjs';
const gate = { status: 'PASS', analyzed: expected, analysisId: 'scan-1' };
const proof = { expected, before: expected, after: expected, ci, gate };
for (const [name, change] of Object.entries({
  'two equally stale heads': { before: base, after: base },
  'missing CI': { ci: null },
  'omitted analysis': { gate: { ...gate, analysisId: undefined } },
  'empty analysis': { gate: { ...gate, analysisId: ' ' } },
  'uppercase SHA': {
    expected: expected.toUpperCase(),
    before: expected.toUpperCase(),
    after: expected.toUpperCase(),
    ci: { ...ci, head_sha: expected.toUpperCase() },
    gate: { ...gate, analyzed: expected.toUpperCase() },
  },
}))
  test('reject ' + name, () => assert.equal(assessCandidate({ ...proof, ...change }), false));

test('keep all green signals but replace the analyzed SHA', () => {
  assert.equal(assessCandidate(proof), true);
  assert.equal(assessCandidate({ ...proof, gate: { ...gate, analyzed: base } }), false);
});
