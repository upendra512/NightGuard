import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { watch } from '../src/watch.mjs';
import { monitor, observe } from '../src/monitor.mjs';
import { summary } from '../src/summary.mjs';
import manifest from '../package.json' with { type: 'json' };

function timer() {
  let t = 100;
  return {
    clock: () => t,
    sleep: async (ms) => {
      t += ms;
    },
  };
}

test('a final fresh check at the deadline and logged failures use real elapsed differences', async () => {
  const events = [];
  const result = await watch({
    ...timer(),
    durationMs: 25,
    intervalMs: 10,
    log: (event, data) => events.push({ event, ...data }),
    sweep: async (i) => {
      if (i === 2) throw new Error('private');
    },
  });
  assert.deepEqual(result, { attempts: 4, successes: 3, elapsedMs: 25 });
  assert.deepEqual(
    events.filter((e) => e.event === 'sweep-start').map((e) => e.elapsedMs),
    [0, 10, 20, 25],
  );
  assert.equal(events.filter((e) => e.event === 'sweep-error').length, 1);
  assert.doesNotMatch(JSON.stringify(events), /private/);
});

test('slow work runs serially without replaying missed intervals', async () => {
  const time = timer();
  const result = await watch({
    ...time,
    durationMs: 11,
    intervalMs: 3,
    log: () => {},
    sweep: async () => time.sleep(12),
  });
  assert.deepEqual(result, { attempts: 2, successes: 2, elapsedMs: 24 });
});

test('invalid delays and log failures stop the watcher', async () => {
  for (const durationMs of [0, -1, NaN, 1.2, 2 ** 31])
    await assert.rejects(watch({ durationMs, intervalMs: 1 }), RangeError);
  await assert.rejects(
    watch({
      durationMs: 5,
      intervalMs: 1,
      log: () => {
        throw new Error('disk full');
      },
    }),
    /disk full/,
  );
});

const revision = 'a'.repeat(40);
function settings(t) {
  const state = mkdtempSync(join(tmpdir(), 'nightguard-shift-'));
  t.after(() => rmSync(state, { force: true, recursive: true }));
  const out = join(state, 'report');
  const prompts = [];
  const model = {
    id: 'controlled',
    supports: ['text'],
    async generate({ messages }) {
      prompts.push(messages.at(-1).content);
      return { content: 'KEEP' };
    },
  };
  async function get(raw, options) {
    const url = new URL(raw);
    if (url.host !== 'api.github.com') assert.equal(options.headers?.Authorization, undefined);
    if (url.pathname.endsWith('commits/main')) return Response.json({ sha: revision });
    if (url.pathname.endsWith('/runs'))
      return Response.json({
        workflow_runs: [
          {
            status: 'completed',
            conclusion: 'success',
            head_branch: 'main',
            event: 'push',
            head_sha: revision,
          },
        ],
      });
    if (url.pathname.endsWith('/search'))
      return Response.json({ analyses: [{ key: 'k1', revision }] });
    if (url.pathname.endsWith('/project_status'))
      return Response.json({ projectStatus: { status: 'OK' } });
    if (url.host === 'registry.npmjs.org') {
      const name = decodeURIComponent(url.pathname.split('/')[1]);
      return Response.json({ name, version: manifest.dependencies[name] });
    }
    throw new Error('Unexpected request');
  }
  return {
    ...timer(),
    mode: 'full',
    state,
    out,
    root: '.',
    model,
    prompts,
    repo: 'team/project',
    project: 'key',
    revision,
    get,
    dependencies: manifest.dependencies,
    token: 'private',
    durationMs: 10,
    intervalMs: 10,
  };
}

test('recheck live evidence, reuse the completed pin diagnosis, flag a moved main', async (t) => {
  const s = settings(t);
  s.root = join(s.state, 'source');
  cpSync('examples/legacy', s.root, { recursive: true });
  writeFileSync(join(s.root, '.nvmrc'), '24.10.0\n');
  assert.equal((await observe(s)).decision, 'KEEP');
  assert.equal(s.prompts.length, 4);
  const moved = await observe({ ...s, revision: 'c'.repeat(40) });
  assert.equal(moved.decision, 'REVIEW');
  assert.equal(moved.reason, 'main moved');
  assert.equal(s.prompts.length, 6);
  assert.doesNotMatch(JSON.stringify(s.prompts), /private/);
});

test('an interrupted live fetch is visible in both the morning report and the journal', async (t) => {
  const s = settings(t);
  let broken = true;
  const result = await monitor({
    ...s,
    mode: 'ci',
    get: (...args) => {
      if (broken) {
        broken = false;
        throw new Error('private');
      }
      return s.get(...args);
    },
  });
  assert.equal(result.successes, 1);
  const lines = readFileSync(join(s.out, 'events.jsonl'), 'utf8');
  const rows = lines
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
  assert.equal(rows.at(-1).event, 'finish');
  assert.deepEqual(
    rows.filter((r) => r.event === 'observation').map((r) => r.decision),
    ['REVIEW', 'KEEP'],
  );
  const report = readFileSync(join(s.out, 'morning.md'), 'utf8');
  assert.match(report, /2 checks · 1 flagged/);
  assert.match(report, /check interrupted/);
  assert.doesNotMatch(lines + report, /private/);
  await assert.rejects(monitor(s), { code: 'EEXIST' });
});

test('unavailable registry and model disagreement require review', async (t) => {
  const s = settings(t);
  const row = await observe({
    ...s,
    mode: 'packages',
    get: async () => new Response('', { status: 503 }),
  });
  assert.equal(row.decision, 'REVIEW');
  assert.equal(row.reason, 'registry unavailable');
  const report = summary([
    { time: new Date().toISOString(), ...row, reason: 'first|second\nthird' },
  ]);
  assert.match(report, /Last dependency scan/);
  assert.ok(report.includes('first\\|second third'));
});

test('an exact engine minimum has no repair choice and bypasses both pin prompts', async (t) => {
  const s = settings(t);
  const result = await observe(s);
  assert.equal(result.pin, 'SKIP');
  assert.equal(result.decision, 'KEEP');
  assert.equal(s.prompts.length, 2);
});

test('a missing gate does not hide a release reviewer flag on current pins', async (t) => {
  const s = settings(t);
  const get = (url, options) =>
    new URL(url).pathname.endsWith('/search')
      ? Response.json({ analyses: [] })
      : s.get(url, options);
  s.model.generate = async () => ({ content: 'REVIEW' });
  const row = await observe({ ...s, get });
  assert.equal(row.decision, 'REVIEW');
  assert.equal(row.updates, 0);
  assert.equal(row.reason, 'Sonar MISSING, release reviewer flagged clear checks');
});

test('invalid release advice and a CI disagreement remain distinguishable', async (t) => {
  const s = settings(t);
  const replies = ['REVIEW', 'INVALID'];
  s.model.generate = async () => ({ content: replies.shift() });
  const row = await observe(s);
  assert.equal(row.decision, 'REVIEW');
  assert.equal(
    row.reason,
    'CI reviewer flagged clear checks, release reviewer returned invalid advice',
  );
});

test('a push or an outage during inference cannot leave a green decision', async (t) => {
  const s = settings(t);
  for (const final of ['b'.repeat(40), null]) {
    let reads = 0;
    const row = await observe({
      ...s,
      get: (url, options) => {
        if (new URL(url).pathname.endsWith('/main') && ++reads === 2) {
          if (!final) throw new Error('private');
          return Response.json({ sha: final });
        }
        return s.get(url, options);
      },
    });
    assert.equal(row.decision, 'REVIEW');
    assert.equal(row.reason, final ? 'main moved during review' : 'main recheck unavailable');
    assert.equal(row.analysisId, 'k1');
    assert.equal(row.analyzed, revision);
  }
});

test('a release-only KEEP still requires the pinned main revision', async (t) => {
  const s = settings(t);
  const row = await observe({ ...s, mode: 'packages', revision: 'b'.repeat(40) });
  assert.equal(row.decision, 'REVIEW');
  assert.equal(row.finalSha, revision);
});

test('a model outage keeps factual findings without inflating successful sweep counts', async (t) => {
  const s = settings(t);
  s.model.generate = async () => {
    throw new Error('private');
  };
  const run = await monitor(s);
  assert.equal(run.successes, 0);
  const journal = readFileSync(join(s.out, 'events.jsonl'), 'utf8');
  assert.doesNotMatch(journal, /private/);
  const rows = journal.trim().split('\n').map(JSON.parse);
  const errors = rows.filter((r) => r.event === 'sweep-error');
  assert.deepEqual(
    errors.map((e) => e.elapsedMs),
    [0, 10],
  );
  for (const row of rows.filter((r) => r.event === 'observation')) {
    assert.equal(row.ok, false);
    assert.equal(row.decision, 'REVIEW');
    assert.equal(row.ci, 'success');
    assert.equal(row.packages.length, 4);
    assert.equal(row.reason, 'CI reviewer unavailable, release reviewer unavailable');
  }
});

test('GitHub outage preserves npm results, without carrying a previous successful SHA', async (t) => {
  const s = settings(t);
  const row = await observe({
    ...s,
    get: (url, options) => {
      if (new URL(url).hostname === 'api.github.com') throw new Error('private');
      return s.get(url, options);
    },
  });
  assert.equal(row.sha, undefined);
  assert.equal(row.decision, 'REVIEW');
  assert.equal(row.incomplete, true);
  assert.equal(row.reason, 'build check interrupted');
  assert.equal(row.packages.length, 4);
  assert.equal(row.pin, 'SKIP');
});

test('a proven release match can never clear a missing gate or an unavailable reviewer', async (t) => {
  const s = settings(t);
  const { default: lock } = await import('../package-lock.json', { with: { type: 'json' } });
  s.model.generate = async () => ({ content: 'REVIEW' });
  const get = (url, opts) =>
    new URL(url).pathname.endsWith('/search') ? Response.json({ analyses: [] }) : s.get(url, opts);
  const combined = await observe({ ...s, lock, get });
  assert.equal(combined.releaseReconciled, true);
  assert.equal(combined.reason, 'Sonar MISSING');
  assert.equal(combined.decision, 'REVIEW');
  assert.equal(combined.advice, 'REVIEW / REVIEW');
  const clear = await observe({ ...s, lock, mode: 'packages' });
  assert.equal(clear.decision, 'KEEP');
  assert.match(clear.reason, /lockfile/);
  s.model.generate = async () => {
    throw new Error('unavailable');
  };
  const offline = await observe({ ...s, lock, mode: 'packages' });
  assert.equal(offline.decision, 'REVIEW');
  assert.equal(offline.incomplete, true);
});

test('only the official Sonar check on the same revision and branch can resolve CI dissent', async (t) => {
  const s = settings(t);
  s.model.generate = async () => ({ content: 'REVIEW' });
  const check = {
    name: 'SonarCloud Code Analysis',
    status: 'completed',
    conclusion: 'success',
    head_sha: revision,
    app: { id: 12526, slug: 'sonarqubecloud' },
    details_url: 'https://sonarcloud.io/dashboard?id=key&branch=main',
  };
  for (const delta of [
    {},
    { app: { id: 1, slug: 'sonarqubecloud' } },
    { status: 'pending' },
    { head_sha: 'e'.repeat(40) },
    { conclusion: 'neutral' },
    { name: 'Other' },
    { details_url: 'https://sonarcloud.io/dashboard?id=key&branch=test' },
    { details_url: 'https://sonarcloud.io/dashboard?id=other&branch=main' },
    { details_url: 'https://sonarcloud.io/dashboard?id=key&id=other&branch=main' },
    { details_url: 'https://sonarcloud.io/dashboard?id=key&branch=main&branch=test' },
    { details_url: 'https://sonarcloud.io/dashboard?id=key&branch=main&pullRequest=4' },
  ]) {
    const get = (url, opts) =>
      new URL(url).pathname.endsWith('/check-runs')
        ? Response.json({ total_count: 1, check_runs: [{ ...check, ...delta }] })
        : s.get(url, opts);
    const row = await observe({ ...s, mode: 'ci', get });
    assert.equal(row.advice, 'REVIEW');
    assert.equal(row.decision, Object.keys(delta).length === 0 ? 'KEEP' : 'REVIEW');
  }
});
