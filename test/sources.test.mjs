import test from 'node:test';
import assert from 'node:assert/strict';
import { sonarGate } from '../src/sonar.mjs';
import { latest } from '../src/github.mjs';
import { checkPackage, releases } from '../src/registry.mjs';
import { reviewCI, reviewPackages } from '../src/crew.mjs';
import { normalize } from '../src/provider.mjs';

const sha = 'a'.repeat(40);
const other = 'b'.repeat(40);
const analysis = { analyses: [{ key: 'k1', revision: sha }] };
const gate = (status) => ({ projectStatus: { status } });
const repo = 'team/project';
function source(...answers) {
  const calls = [];
  const get = async (url, opts) => {
    calls.push({ url: new URL(url), opts });
    const data = answers.shift();
    if (data instanceof Error) throw data;
    return data instanceof Response ? data : Response.json(data);
  };
  return { get, calls };
}

test('the gate is bound to the exact analysis key for the current revision', async () => {
  for (const [value, expected] of [
    ['OK', 'PASS'],
    ['ERROR', 'FAIL'],
    ['WARN', 'UNKNOWN'],
    ['NONE', 'UNKNOWN'],
  ]) {
    const { get, calls } = source(analysis, gate(value));
    const result = await sonarGate('team:project', sha, get);
    assert.equal(result.status, expected);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url.searchParams.get('project'), 'team:project');
    assert.equal(calls[1].url.search, '?analysisId=k1');
    for (const { url, opts } of calls) {
      assert.equal(url.origin, 'https://sonarcloud.io');
      assert.equal(opts.headers, undefined);
      assert.equal(opts.redirect, 'error');
      assert.ok(opts.signal instanceof AbortSignal);
    }
  }
});

test('stale, malformed and unavailable analyses never borrow a green gate', async () => {
  for (const [input, status] of [
    [{ analyses: [] }, 'MISSING'],
    [new Response('', { status: 404 }), 'MISSING'],
    [{ analyses: [{ revision: other, key: 'k2' }] }, 'STALE'],
    [null, 'UNKNOWN'],
    [{}, 'UNKNOWN'],
    [{ analyses: [{ revision: sha }] }, 'UNKNOWN'],
    [new Response('', { status: 403 }), 'UNKNOWN'],
    [new Error('private'), 'UNKNOWN'],
  ]) {
    const { get, calls } = source(input, gate('OK'));
    assert.deepEqual(await sonarGate('a', sha, get), { status });
    assert.equal(calls.length, 1);
  }
  assert.equal(
    (await sonarGate('a', sha, source(analysis, new Response('bad')).get)).status,
    'UNKNOWN',
  );
  const { get, calls } = source();
  await assert.rejects(sonarGate('../x', sha, get));
  await assert.rejects(sonarGate('a', 'unknown', get));
  assert.equal(calls.length, 0);
});

test('only completed main push tests on the observed SHA can pass', async () => {
  const row = {
    head_sha: sha,
    head_branch: 'main',
    event: 'push',
    status: 'completed',
    conclusion: 'success',
  };
  for (const [patch, expected] of [
    [{}, 'success'],
    [{ head_sha: other }, 'unknown'],
    [{ event: 'pull_request' }, 'unknown'],
    [{ head_branch: 'dev' }, 'unknown'],
    [{ status: 'queued' }, 'pending'],
    [{ conclusion: 'failure' }, 'failure'],
    [{ conclusion: 'timed_out' }, 'failure'],
    [{ conclusion: 'action_required' }, 'failure'],
    [{ conclusion: 'skip' }, 'unknown'],
  ]) {
    const { get, calls } = source({ sha }, { workflow_runs: [{ ...row, ...patch }] });
    assert.deepEqual(await latest(repo, get, 'test-token'), { sha, ci: expected });
    assert.equal(calls[1].url.searchParams.get('head_sha'), sha);
    for (const { url, opts } of calls) {
      assert.equal(url.origin, 'https://api.github.com');
      assert.equal(opts.redirect, 'error');
      assert.equal(opts.headers.Authorization, 'Bearer test-token');
    }
  }
  assert.deepEqual(await latest(repo, source({ sha }, new Error('failure')).get), {
    sha,
    ci: 'unknown',
  });
  await assert.rejects(latest(repo, source({ sha: 42 }).get));
  for (const unsafe of ['a/..', 'a/xx?y', 'a/b/c', 'a/b#', '/'])
    await assert.rejects(latest(unsafe, source().get), TypeError);
  for (const token of ['', 'token\nheader', 'x'.repeat(513), { secret: true }]) {
    const { get, calls } = source();
    await assert.rejects(latest(repo, get, token), TypeError);
    assert.equal(calls.length, 0);
  }
});

test('release checks accept stable numeric pins and query only known public packages', async () => {
  for (const [version, change] of [
    ['1.0.0', 'ahead'],
    ['1.2.3', 'current'],
    ['1.2.4', 'patch'],
    ['1.3.0', 'minor'],
    ['2.0.0', 'major'],
    ['2.0.0-beta.1', 'unknown'],
  ]) {
    const name = '@future-agi/omega-sdk';
    const { get, calls } = source({ name, version });
    assert.equal((await checkPackage(name, '1.2.3', get)).change, change);
    assert.equal(calls[0].url.href, 'https://registry.npmjs.org/@future-agi%2Fomega-sdk/latest');
  }
  const unknown = await checkPackage(
    'semver',
    '1.0.0',
    source({ name: 'foo', version: '1.0.0' }).get,
  );
  assert.equal(unknown.latest, null);
  const { get, calls } = source();
  await assert.rejects(checkPackage('@private/project', '1.0.0', get));
  assert.equal(calls.length, 0);
});

test('missing dependency pins become reviewable evidence instead of aborting the scan', async () => {
  const { get, calls } = source({ name: 'semver', version: '7.8.6' });
  const rows = await releases({ semver: '7.8.6' }, get);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows.filter((row) => row.change === 'unknown').map((row) => row.name), [
    '@future-agi/omega-core',
    '@future-agi/omega-sdk',
    '@future-agi/omega-memory',
  ]);
  assert.equal(calls.length, 1);
});

function agent(content) {
  return {
    id: 'test',
    supports: ['text'],
    async generate() {
      return { content };
    },
  };
}
test('Omega model advice cannot override missing evidence or an update', async () => {
  const good = { conclusion: 'success', gate: 'PASS', changed: false };
  const keep = agent('KEEP');
  assert.equal(normalize(' REVIEW\n'), 'REVIEW');
  assert.equal((await reviewCI(keep, good)).decision, 'KEEP');
  for (const patch of [
    { conclusion: 'failure' },
    { conclusion: 'pending' },
    { gate: 'FAIL' },
    { gate: 'MISSING' },
    { gate: 'STALE' },
    { changed: true },
  ]) {
    assert.deepEqual(await reviewCI(keep, { ...good, ...patch }), {
      advice: 'KEEP',
      decision: 'REVIEW',
    });
  }
  assert.deepEqual(await reviewCI(agent('KEEP\nprivate'), good), {
    advice: 'INVALID',
    decision: 'REVIEW',
  });
  await assert.rejects(reviewCI(keep, { ...good, gate: 'free text' }), TypeError);
  assert.equal((await reviewPackages(keep, ['current', 'major'])).decision, 'REVIEW');
  assert.equal((await reviewPackages(keep, ['current'])).decision, 'KEEP');
});

test('the release reviewer sees the actual counts and only observed exceptions', async () => {
  const prompts = [];
  const model = {
    ...agent('KEEP'),
    async generate({ messages }) {
      prompts.push(messages.at(-1).content);
      return { content: 'KEEP' };
    },
  };
  const current = Array(4).fill('current');
  assert.equal((await reviewPackages(model, current)).decision, 'KEEP');
  assert.match(prompts[0], /4 of 4/);
  assert.match(prompts[0], /Exceptions: none\./);
  for (const state of ['major', 'minor', 'patch', 'ahead', 'unknown']) {
    const result = await reviewPackages(model, ['current', state, 'current', 'current']);
    assert.deepEqual(result, { advice: 'KEEP', decision: 'REVIEW' });
    assert.match(prompts.at(-1), /3 of 4/);
    assert.ok(prompts.at(-1).includes(`Exceptions: ${state}.`));
  }
  const mixed = await reviewPackages(model, ['ahead', 'current', 'unknown', 'patch']);
  assert.equal(mixed.decision, 'REVIEW');
  assert.match(prompts.at(-1), /1 of 4/);
  assert.match(prompts.at(-1), /ahead, unknown, patch/);
});

test('a current release still needs valid KEEP advice', async () => {
  for (const content of ['REVIEW', 'UPGRADE', 'KEEP or REVIEW', normalize('')]) {
    const result = await reviewPackages(agent(content), Array(4).fill('current'));
    assert.equal(result.decision, 'REVIEW');
  }
});

test('malformed and sparse release evidence cannot become an all-current verdict', async () => {
  for (const states of [null, 'current', [], new Array(4), ['current', , 'current'], ['invalid']])
    await assert.rejects(reviewPackages(agent('KEEP'), states), TypeError);
});

test('the replay distinguishes a false alert from two simulated exceptions', async () => {
  const { recheckReleases } = await import('../scripts/recheck-releases.mjs');
  const rows = await recheckReleases(agent('REVIEW'));
  assert.deepEqual(rows[0].states, Array(4).fill('current'));
  assert.deepEqual(rows.map((row) => row.states[0]), ['current', 'patch', 'unknown']);
  assert.deepEqual(rows.map((row) => row.expected), ['KEEP', 'REVIEW', 'REVIEW']);
  assert.deepEqual(rows.filter((row) => row.expected !== row.decision).map((row) => row.source), [
    'recorded',
  ]);
});
