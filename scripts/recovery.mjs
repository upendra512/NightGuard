import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { resolve, join } from 'node:path';
import { readFileSync, existsSync, mkdtempSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
if (process.platform !== 'linux') throw new Error('This demonstration needs Linux process groups');
const dir = mkdtempSync(join(tmpdir(), 'nightguard-recovery-'));
const read = (p) => readFileSync(join(dir, p), 'utf8');
const root = resolve('examples/legacy');
const step = `
import {run} from ${JSON.stringify(pathToFileURL('src/run.mjs'))}
import {tirionProvider} from ${JSON.stringify(pathToFileURL('src/provider.mjs'))}
const model=tirionProvider(), generate=model.generate;
let calls=0;
model.generate=async cfg=>{calls++; process.send({calls,time:new Date().toISOString()});return generate(cfg)};
const result=await run({root:process.argv[1],dir:process.argv[2],model});
process.send({status:result.verdict,resumed:result.resumed,calls,time:new Date().toISOString()});
`;
const start = () =>
  spawn(process.execPath, ['--input-type=module', '-e', step, root, dir], {
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
const first = start();
const exited = once(first, 'exit');
first.on('message', async (msg) => {
  console.log('before interruption', msg);
  if (msg.calls === 2 && !msg.status) {
    const state = JSON.parse(read('checkpoint.json'));
    assert.deepEqual(state.nextNodeIds, ['repair']);
    console.log('persisted diagnosis', state.state.nodes.diagnose.content);
    await delay(850);
    if (first.exitCode === null) {
      process.kill(-first.pid, 'SIGKILL');
      console.log('SIGKILL issued to worker group', new Date().toISOString());
    }
  }
});
assert.equal((await exited)[1], 'SIGKILL');
assert(!existsSync(join(dir, 'result.json')));
const second = start();
let finished;
second.on('message', (msg) => {
  console.log('after restart', msg);
  finished = msg;
});
assert.equal((await once(second, 'exit'))[0], 0);
assert.equal(finished.resumed, true);
assert.equal(finished.calls, 1);
if (finished.status === 'PROPOSE') {
  execFileSync('git', ['apply', '--check', join(dir, 'repair.patch')], { cwd: root });
  console.log('git apply --check passed');
}
assert.equal(readFileSync(join(root, '.nvmrc'), 'utf8'), '20.12.2\n');
console.log('source unchanged');
