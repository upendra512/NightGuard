import { fork } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { prepareRepair } from '../src/repair.mjs';
import { tirionProvider } from '../src/provider.mjs';

const root = resolve('examples/legacy');
const emit = (row) => console.log(JSON.stringify({ time: new Date().toISOString(), ...row }));
if (process.send) {
  const model = tirionProvider({ writerHome: process.env.NIGHTGUARD_WRITER_HOME });
  const ask = model.generate;
  let calls = 0;
  model.generate = async (input) => {
    process.send({ event: 'call', calls: ++calls });
    return ask(input);
  };
  const result = await prepareRepair({ root, dir: process.argv[2], model, emit });
  process.send({ event: 'result', calls, verdict: result.verdict, proposed: result.proposed });
} else {
  if (process.platform !== 'linux') throw new Error('Requires Linux process groups');
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-drill-'));
  const launch = () => fork(fileURLToPath(import.meta.url), [dir], { detached: true });
  const read = (file) => readFileSync(join(dir, file), 'utf8');
  try {
    const worker = launch();
    const exit = once(worker, 'exit');
    let kill;
    worker.on('message', (row) => {
      emit(row);
      if (row.event === 'call' && row.calls === 2) {
        kill = delay(700).then(() => {
          if (worker.exitCode === null && worker.signalCode === null) {
            process.kill(-worker.pid, 'SIGKILL');
            emit({ event: 'SIGKILL', during: 'repair' });
          }
        });
      }
    });
    assert.equal((await exit)[1], 'SIGKILL');
    await kill;
    const saved = JSON.parse(read('checkpoint.json'));
    assert.deepEqual(saved.nextNodeIds, ['repair']);
    assert.equal(existsSync(join(dir, 'repair.patch')), false);
    emit({ event: 'restored', diagnosis: saved.state.nodes.diagnose.content, next: 'repair' });
    const resumed = launch();
    let result;
    resumed.on('message', (row) => {
      emit(row);
      result = row;
    });
    assert.equal((await once(resumed, 'exit'))[0], 0);
    assert.equal(result.event, 'result');
    assert.equal(result.calls, 1);
    assert.equal(result.verdict, 'PROPOSE');
    assert.equal(result.proposed, '22.18.0');
    assert.equal(readFileSync(join(root, '.nvmrc'), 'utf8'), '20.12.2\n');
    emit({ event: 'verified', unchanged: true, patch: read('repair.patch') });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
