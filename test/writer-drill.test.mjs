import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { inspect } from '../src/inspector.mjs';

const drill = new URL('../scripts/writer-drill.mjs', import.meta.url);
function workspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-drill-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
async function run(cwd, args = []) {
  const worker = fork(drill, args, { cwd, silent: true });
  let output = '';
  worker.stdout.on('data', (chunk) => {
    output += chunk;
  });
  worker.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const messages = [];
  worker.on('message', (msg) => messages.push(msg));
  const [code] = await once(worker, 'close');
  return { code, output, messages };
}

const linux = { skip: process.platform !== 'linux', timeout: 30000 };
test('the drill rejects command-line paths without touching either directory', linux, async (t) => {
  const dir = workspace(t);
  const other = workspace(t);
  const { code, output } = await run(dir, [other]);
  assert.notEqual(code, 0);
  assert.match(output, /takes no arguments/);
  assert.deepEqual(readdirSync(dir), []);
  assert.deepEqual(readdirSync(other), []);
});
test('the worker refuses a shared working directory', linux, async (t) => {
  const dir = workspace(t);
  chmodSync(dir, 0o755);
  const { code, output } = await run(dir);
  assert.notEqual(code, 0);
  assert.match(output, /private drill directory/);
  assert.deepEqual(readdirSync(dir), []);
});
test('a cached correction stays out of worker output and IPC', linux, async (t) => {
  const dir = workspace(t);
  const input = inspect('examples/legacy');
  const prior = '21.0.0';
  const nodes = { diagnose: { content: 'UPGRADE' }, repair: { content: prior } };
  const save = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data));
  save('checkpoint.json', { phase: 'finished', state: { input, nodes } });
  save('revision.json', { fingerprint: input.fingerprint, prior, content: '27.42.137' });
  const { code, output, messages } = await run(dir);
  assert.equal(code, 0);
  assert.match(output, /"event":"stop"/);
  assert.ok(!output.includes('27.42.137'));
  assert.deepEqual(messages, [{ event: 'result', calls: 0, accepted: false }]);
});
