import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyMain } from '../scripts/gate.mjs';

const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);
const repo = 'team/project';

async function check({ revision = sha, status = 'OK', final = sha, ci = 'success',
  expected = sha, missing = false, broken = false } = {}) {
  let reads = 0;
  const calls = [];
  async function get(raw, options) {
    const url = new URL(raw);
    calls.push(url);
    if (url.hostname === 'api.github.com') {
      assert.equal(options.headers.Authorization, 'Bearer test-only');
      if (url.pathname.endsWith('/main')) return Response.json({ sha: ++reads === 1 ? sha : final });
      return Response.json({ workflow_runs: [{
        head_sha: sha, head_branch: 'main', event: 'push', status: 'completed', conclusion: ci,
      }] });
    }
    assert.equal(options.headers, undefined);
    if (url.pathname.endsWith('/search')) {
      if (broken) throw new Error('private');
      if (missing) return new Response(null, { status: 404 });
      return Response.json({ analyses: [{ revision, key: 'k-42' }] });
    }
    return Response.json({ projectStatus: { status } });
  }
  const result = await verifyMain({ repo, project: 'team_project', get, token: 'test-only', expected });
  assert.equal(reads, 2);
  assert.equal(calls[2].searchParams.get('branch'), 'main');
  assert.doesNotMatch(JSON.stringify(result), /private|test-only/);
  return { result, calls };
}

test('gate proof requires matching main, successful CI and a specific passing analysis', async () => {
  const { result, calls } = await check();
  assert.equal(result.ready, true);
  assert.deepEqual(result.gate, { status: 'PASS', analyzed: sha, analysisId: 'k-42' });
  assert.equal(calls[3].search, '?analysisId=k-42');
  for (const delta of [{ final: other }, { expected: other }, { ci: 'failure' },
    { status: 'ERROR' }, { status: 'NONE' }, { missing: true }, { broken: true }]) {
    assert.equal((await check(delta)).result.ready, false);
  }
});

test('stale Sonar analysis is identified without consulting an unrelated gate', async () => {
  const { result, calls } = await check({ revision: other });
  assert.equal(result.ready, false);
  assert.deepEqual(result.gate, { status: 'STALE', analyzed: other });
  assert.equal(calls.length, 4);
  await assert.rejects(verifyMain({ repo, project: '../' }), TypeError);
});
