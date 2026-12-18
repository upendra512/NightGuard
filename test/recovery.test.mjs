import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { run } from '../src/run.mjs';
import { inspect } from '../src/inspector.mjs';

const read = (path) => readFileSync(path, 'utf8');
function fixture(t) {
  const temp = mkdtempSync(join(tmpdir(), 'nightguard-test-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const root = join(temp, 'source');
  const dir = join(temp, 'run');
  cpSync('examples/legacy', root, { recursive: true });
  return { root, dir };
}

function answers(...responses) {
  let calls = 0;
  const model = {
    id: 'unit-test',
    supports: ['text'],
    async generate() {
      const content = responses[calls++];
      if (content === undefined) throw new Error('Unexpected replay');
      return { content };
    },
  };
  return { model, count: () => calls };
}

test(
  'real process interruption restores the diagnosis without repeating it',
  { timeout: 60000 },
  async (t) => {
    const { root, dir } = fixture(t);
    const worker = `
    import { run } from ${JSON.stringify(pathToFileURL('src/run.mjs'))}
    let calls = 0
    const model = {id: 'unit-test', supports: ['text'], async generate() {
      if (++calls === 1) return {content:'UPGRADE'}
      process.send('repair-started')
      return new Promise(() => setInterval(() => {}, 1000))
    }}
    await run({root:process.argv[1],dir:process.argv[2],model})
  `;
    const child = spawn(process.execPath, ['--input-type=module', '--eval', worker, root, dir], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    t.after(() => {
      if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
    });
    const exit = once(child, 'exit');
    const signal = await Promise.race([once(child, 'message'), exit]);
    assert.equal(signal[0], 'repair-started');
    const saved = JSON.parse(read(join(dir, 'checkpoint.json')));
    assert.deepEqual(saved.nextNodeIds, ['repair']);
    child.kill('SIGKILL');
    assert.equal((await exit)[1], 'SIGKILL');
    const recovery = answers('UPGRADE');
    const summary = await run({ root, dir, model: recovery.model });
    assert.equal(summary.verdict, 'PROPOSE');
    assert.equal(summary.resumed, true);
    assert.equal(recovery.count(), 1);
    assert.match(read(join(dir, 'repair.patch')), /-20\.12\.2\n\+22\.18\.0/);
    execFileSync('git', ['apply', '--check', join(dir, 'repair.patch')], { cwd: root });
    assert.match(read(join(dir, 'morning.md')), /22\.18\.0/);
    assert.equal(read(join(root, '.nvmrc')), '20.12.2\n');
    const same = await run({ root, dir, model: recovery.model });
    assert.deepEqual(same, summary);
    assert.equal(recovery.count(), 1);
  },
);

test('disagreement, non-pin output and overbroad fixes cannot produce patches', async (t) => {
  for (const [decision, value] of [
    ['KEEP', '22.18.0'],
    ['UPGRADE', '22.18.0\nprivate-sentinel'],
    ['UPGRADE', '25.0.0'],
  ]) {
    const { root, dir } = fixture(t);
    const result = await run({ root, dir, ...answers(decision, value) });
    assert.ok(['BLOCK', 'REVIEW'].includes(result.verdict));
    assert.equal(existsSync(join(dir, 'repair.patch')), false);
    assert.doesNotMatch(read(join(dir, 'morning.md')), /private-sentinel/);
    assert.doesNotMatch(read(join(dir, 'events.jsonl')), /private-sentinel/);
  }
});

test('changing a file while the agents run invalidates the proposal', async (t) => {
  const { root, dir } = fixture(t);
  const model = {
    id: 'unit-test',
    supports: ['text'],
    async generate() {
      writeFileSync(join(root, '.nvmrc'), '24.1.0\n');
      return { content: 'UPGRADE' };
    },
  };
  await assert.rejects(run({ root, dir, model }), /changed/);
  assert.equal(existsSync(join(dir, 'repair.patch')), false);
});

test('a compliant pin produces a report without a patch', async (t) => {
  const { root, dir } = fixture(t);
  writeFileSync(join(root, '.nvmrc'), '24.1.0\n');
  const result = await run({ root, dir, ...answers('KEEP', '24.1.0') });
  assert.equal(result.verdict, 'SKIP');
  assert.equal(result.verified, true);
  assert.equal(existsSync(join(dir, 'repair.patch')), false);
  assert.match(read(join(dir, 'morning.md')), /Not checked/);
});

test('an existing run directory is restricted before writing private state', async (t) => {
  const { root, dir } = fixture(t);
  mkdirSync(dir, { mode: 0o755 });
  chmodSync(dir, 0o755);
  await run({ root, dir, ...answers('UPGRADE', '22.18.0') });
  assert.equal(statSync(dir).mode & 0o777, 0o700);
});

test('a completed decision cannot be reused for a changed manifest', async (t) => {
  const { root, dir } = fixture(t);
  await run({ root, dir, ...answers('UPGRADE', '22.18.0') });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ engines: { node: '>=24.0.0' } }));
  await assert.rejects(run({ root, dir, ...answers() }), /Source changed/);
});

test('an incomplete cached decision is never trusted', async (t) => {
  const { root, dir } = fixture(t);
  mkdirSync(dir);
  writeFileSync(
    join(dir, 'result.json'),
    JSON.stringify({ fingerprint: inspect(root).fingerprint, verdict: 'PROPOSE' }),
  );
  await assert.rejects(run({ root, dir, ...answers() }), /Invalid cached result/);
  assert.equal(existsSync(join(dir, 'repair.patch')), false);
});

test('a crash after the final checkpoint can rebuild the report without model calls', async (t) => {
  const { root, dir } = fixture(t);
  await run({ root, dir, ...answers('UPGRADE', '22.18.0') });
  for (const file of ['result.json', 'repair.patch', 'morning.md']) rmSync(join(dir, file));
  const restart = answers();
  const result = await run({ root, dir, ...restart });
  assert.equal(result.verdict, 'PROPOSE');
  assert.equal(restart.count(), 0);
  assert.ok(existsSync(join(dir, 'morning.md')));
});

test('the repair agent gets the diagnosis and exact pins, never raw manifest text', async (t) => {
  const { root, dir } = fixture(t);
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({
      name: 'private-sentinel',
      description: 'This content must never leave inspection.',
      engines: { node: '>=22.18.0' },
    }),
  );
  const prompts = [];
  const model = {
    id: 'unit-test',
    supports: ['text'],
    async generate(request) {
      prompts.push(request.messages.findLast((m) => m.role === 'user').content);
      return { content: prompts.length === 1 ? 'UPGRADE' : '22.18.0' };
    },
  };
  const summary = await run({ root, dir, model });
  assert.equal(summary.verdict, 'PROPOSE');
  assert.equal(prompts.length, 2);
  for (const prompt of prompts) {
    assert.match(prompt, /20\.12\.2/);
    assert.match(prompt, /22\.18\.0/);
    assert.doesNotMatch(prompt, /private-sentinel|\{\{/);
  }
  assert.match(prompts[1], /Diagnosis is UPGRADE/);
  assert.doesNotMatch(read(join(dir, 'checkpoint.json')), /private-sentinel/);
});

test('a changed or missing proposal cannot be reused as verified', async (t) => {
  const { root, dir } = fixture(t);
  await run({ root, dir, ...answers('UPGRADE', 'UPGRADE') });
  const path = join(dir, 'repair.patch');
  writeFileSync(path, 'different contents');
  await assert.rejects(run({ root, dir, ...answers() }), /patch missing or changed/);
  assert.equal(read(path), 'different contents');
  rmSync(path);
  await assert.rejects(run({ root, dir, ...answers() }), /patch missing or changed/);
});

test('a SKIP receipt cannot hide a different proposed pin or an unexpected patch', async (t) => {
  const { root, dir } = fixture(t);
  writeFileSync(join(root, '.nvmrc'), '24.1.0\n');
  const receipt = await run({ root, dir, ...answers('KEEP', 'KEEP') });
  const path = join(dir, 'result.json');
  writeFileSync(path, JSON.stringify({ ...receipt, proposed: '25.0.0' }));
  await assert.rejects(run({ root, dir, ...answers() }), /Invalid cached result/);
  writeFileSync(path, JSON.stringify(receipt));
  writeFileSync(join(dir, 'repair.patch'), 'unexpected');
  await assert.rejects(run({ root, dir, ...answers() }), /Unexpected patch/);
});
