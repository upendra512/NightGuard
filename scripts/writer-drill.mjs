import { fork } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { tirionProvider } from '../src/provider.mjs';

const root = fileURLToPath(new URL('../examples/legacy/', import.meta.url));
const fixture = { file: '.nvmrc', current: '20.12.2', proposed: '22.18.0' };
const patch = '--- a/.nvmrc\n+++ b/.nvmrc\n@@ -1 +1 @@\n-20.12.2\n+22.18.0\n';
const emit = (event, details = {}) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), event, ...details }));

// The parent chooses the private working directory. Accept no path arguments.
function workerDirectory() {
  const dir = process.cwd();
  const info = statSync(dir);
  if (
    dirname(dir) !== realpathSync(tmpdir()) ||
    !/^nightguard-drill-[A-Za-z0-9]{6}$/.test(basename(dir)) ||
    info.uid !== process.getuid() ||
    (info.mode & 0o077) !== 0
  ) {
    throw new Error('Expected a private drill directory');
  }
  return dir;
}

// The private trace may contain cached inputs. Publish only known progress
// markers and independently checked fixture values, never arbitrary fields.
const markers = ['start', 'resume', 'verify', 'retry', 'draft', 'stop'];
const phases = ['after_superstep', 'finished', 'failed'];
function progress({ event, step, phase }) {
  const marker = markers.find((name) => name === event);
  if (marker) emit(marker);
  const state = phases.find((name) => name === phase);
  if (event === 'checkpoint' && state && Number.isSafeInteger(step)) {
    emit('checkpoint', { step, phase: state });
  }
}

async function runWorker() {
  const dir = workerDirectory();
  const { prepareRepair } = await import('../src/repair.mjs');
  const model = tirionProvider({ writerHome: process.env.NIGHTGUARD_WRITER_HOME });
  const ask = model.generate;
  let calls = 0;
  model.generate = async (input) => {
    process.send({ event: 'call', calls: ++calls });
    return ask(input);
  };
  const result = await prepareRepair({ root, dir, model, emit: progress });
  const accepted = result.verdict === 'PROPOSE' && result.proposed === fixture.proposed;
  process.send({ event: 'result', calls, accepted });
}

async function interrupt(worker) {
  const exit = once(worker, 'exit');
  let kill;
  worker.on('message', (row) => {
    if (row.event !== 'call') return;
    emit('call', { calls: row.calls });
    if (row.calls === 2) {
      kill = delay(700).then(() => {
        if (worker.exitCode === null && worker.signalCode === null) {
          process.kill(-worker.pid, 'SIGKILL');
          emit('SIGKILL', { during: 'repair' });
        }
      });
    }
  });
  assert.equal((await exit)[1], 'SIGKILL');
  await kill;
}

async function checkResume(worker) {
  let result;
  worker.on('message', (row) => {
    if (row.event === 'call') emit('call', { calls: row.calls });
    if (row.event === 'result') result = row;
  });
  assert.equal((await once(worker, 'exit'))[0], 0);
  assert.equal(result?.calls, 1);
  assert.ok(result.accepted, 'Worker rejected the fixture repair');
  emit('result', { calls: result.calls, verdict: 'PROPOSE', proposed: fixture.proposed });
}

async function runDrill() {
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-drill-'));
  const launch = () => fork(fileURLToPath(import.meta.url), [], { cwd: dir, detached: true });
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  try {
    await interrupt(launch());
    const saved = JSON.parse(read('checkpoint.json'));
    assert.deepEqual(saved.nextNodeIds, ['repair']);
    assert.ok(saved.state.nodes.diagnose.content === 'UPGRADE', 'Unexpected fixture diagnosis');
    assert.equal(existsSync(join(dir, 'repair.patch')), false);
    emit('restored', { diagnosis: 'UPGRADE', next: 'repair' });
    await checkResume(launch());
    assert.ok(readFileSync(join(root, fixture.file), 'utf8') === fixture.current + '\n');
    assert.ok(read('repair.patch') === patch, 'Unexpected fixture patch');
    emit('verified', {
      unchanged: true,
      patch,
      patchHash: createHash('sha256').update(patch).digest('hex'),
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.platform !== 'linux') throw new Error('Requires Linux process groups');
if (process.argv.length !== 2) throw new Error('The writer drill takes no arguments');
if (process.send) await runWorker();
else await runDrill();
