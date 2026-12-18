import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest, prepareRepair } from '../src/repair.mjs';
import { rehearse } from '../src/rehearsal.mjs';
import { inspect } from '../src/inspector.mjs';

const pin = '22.18.0';
const read = (path) => readFileSync(path, 'utf8');
function setup(t, ...answers) {
  const home = mkdtempSync(join(tmpdir(), 'ng-repair-'));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  const root = join(home, 'source'),
    dir = join(home, 'state');
  cpSync('examples/legacy', root, { recursive: true });
  const prompts = [];
  const model = {
    id: 'test',
    supports: ['text'],
    async generate({ messages }) {
      prompts.push(messages.at(-1).content);
      const content = answers.shift();
      if (content === undefined) throw new Error('Unexpected call');
      return { content };
    },
  };
  return { dir, root, model, prompts, patch: join(dir, 'repair.patch') };
}

for (const file of ['.nvmrc', '.node-version']) {
  test('Omega hands diagnosis to the exact file writer for ' + file, async (t) => {
    const s = setup(t, 'UPGRADE', pin);
    if (file !== '.nvmrc') renameSync(join(s.root, '.nvmrc'), join(s.root, file));
    const result = await prepareRepair(s);
    assert.equal(result.verdict, 'PROPOSE');
    assert.equal(result.patchHash, digest(read(s.patch)));
    assert.equal(read(join(s.root, file)), '20.12.2\n');
    assert.match(s.prompts[1], /Diagnosis: UPGRADE/);
    assert.ok(s.prompts[1].includes(file));
    assert.match(read(join(s.dir, 'draft.md')), /exact candidate commit/);
    assert.deepEqual(await prepareRepair(s), result);
    assert.equal(s.prompts.length, 2);
  });
}
for (const value of [
  'UPGRADE',
  'MINIMUM',
  'REVIEW',
  'v22.18.0',
  '22.18.0\nprivate-marker',
  '22.18.0-alpha.1',
  '022.18.0',
]) {
  test('writer cannot export ' + JSON.stringify(value), async (t) => {
    const s = setup(t, 'UPGRADE', value);
    assert.equal((await prepareRepair(s)).verdict, 'BLOCK');
    assert.equal(s.prompts.length, 2);
    assert.ok(!existsSync(s.patch));
    assert.doesNotMatch(read(join(s.dir, 'trace.jsonl')), /private-marker/);
  });
}
test('wrong diagnosis cannot be repaired by a correct version', async (t) => {
  const s = setup(t, 'KEEP', pin);
  assert.equal((await prepareRepair(s)).verdict, 'REVIEW');
  assert.ok(!existsSync(s.patch));
});
test('current pin stays in place', async (t) => {
  const s = setup(t, 'KEEP', '24.0.0');
  writeFileSync(join(s.root, '.nvmrc'), '24.0.0\n');
  assert.equal((await prepareRepair(s)).verdict, 'SKIP');
  assert.ok(!existsSync(s.patch));
});
test('wrong numeric answer receives one constrained correction', async (t) => {
  const s = setup(t, 'UPGRADE', '20.12.2', pin);
  const r = await prepareRepair(s);
  assert.equal(r.revisions, 1);
  assert.equal(r.verdict, 'PROPOSE');
  assert.match(s.prompts[2], /rejected 20.12.2/);
  assert.equal(s.prompts.length, 3);
});
test('stop after two wrong proposals', async (t) => {
  const s = setup(t, 'UPGRADE', '24.1.0', '24.2.0', pin);
  assert.equal((await prepareRepair(s)).verdict, 'REVIEW');
  assert.equal(s.prompts.length, 3);
  assert.ok(!existsSync(s.patch));
});
test('verification failure resumes without repeating correction or diagnosis', async (t) => {
  const s = setup(t, 'UPGRADE', '21.0.0', pin);
  await assert.rejects(
    prepareRepair({
      ...s,
      verify() {
        throw new Error('offline');
      },
    }),
    /offline/,
  );
  assert.ok(!existsSync(s.patch));
  assert.equal((await prepareRepair(s)).verdict, 'PROPOSE');
  assert.equal(s.prompts.length, 3);
});
test('source mutation at verification invalidates output', async (t) => {
  const s = setup(t, 'UPGRADE', pin);
  await assert.rejects(
    prepareRepair({
      ...s,
      verify(input, value) {
        writeFileSync(join(s.root, '.nvmrc'), '24.0.0\n');
        return rehearse(input, value);
      },
    }),
    /Source changed/,
  );
  assert.ok(!existsSync(s.patch));
});
test('unexpected file change in generated patch is blocked', async (t) => {
  const s = setup(t, 'UPGRADE', pin);
  await assert.rejects(prepareRepair({ ...s, verify: () => '+unexpected' }), /Unexpected diff/);
  assert.ok(!existsSync(s.patch));
});
test('rehearsal cannot touch an arbitrary path', (t) => {
  const s = setup(t);
  assert.throws(() => rehearse({ ...inspect(s.root), file: '../other' }, pin), /Rejected/);
});
test('no manifest code executes during rehearsal', async (t) => {
  const s = setup(t, 'UPGRADE', pin);
  const scripts = { test: 'exit 1', postinstall: 'exit 1' };
  writeFileSync(
    join(s.root, 'package.json'),
    JSON.stringify({ scripts, engines: { node: '>=22.18.0' } }),
  );
  assert.equal((await prepareRepair(s)).verdict, 'PROPOSE');
  assert.doesNotMatch(JSON.stringify(s.prompts), /postinstall/);
});
for (const file of ['checkpoint.json', 'proposal.json', 'repair.patch']) {
  test('corrupt ' + file + ' stops cached approval', async (t) => {
    const s = setup(t, 'UPGRADE', pin);
    await prepareRepair(s);
    writeFileSync(join(s.dir, file), '{}');
    await assert.rejects(prepareRepair(s));
    assert.equal(s.prompts.length, 2);
  });
}

for (const phase of ['diagnose', 'repair', 'verify']) {
  test(
    'SIGKILL during ' + phase + ' only replays incomplete work',
    { timeout: 30000 },
    async (t) => {
      const s = setup(
        t,
        ...(phase === 'diagnose' ? ['UPGRADE', pin] : phase === 'repair' ? [pin] : []),
      );
      const child = fork(new URL('./helpers/interrupt.mjs', import.meta.url), [
        s.root,
        s.dir,
        phase,
      ]);
      const exit = once(child, 'exit');
      t.after(() => {
        if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
      });
      assert.equal((await Promise.race([once(child, 'message'), exit]))[0], phase);
      child.kill('SIGKILL');
      assert.equal((await exit)[1], 'SIGKILL');
      assert.ok(!existsSync(s.patch));
      assert.equal((await prepareRepair(s)).verdict, 'PROPOSE');
      assert.equal(s.prompts.length, { diagnose: 2, repair: 1, verify: 0 }[phase]);
      assert.equal(read(join(s.root, '.nvmrc')), '20.12.2\n');
    },
  );
}

test('same fingerprint does not excuse modified checkpoint data', async (t) => {
  const s = setup(t, 'UPGRADE', pin);
  await prepareRepair(s);
  const path = join(s.dir, 'checkpoint.json');
  const checkpoint = JSON.parse(read(path));
  checkpoint.state.input.minimum = '24.0.0';
  writeFileSync(path, JSON.stringify(checkpoint));
  await assert.rejects(prepareRepair(s), /Checkpoint/);
  assert.equal(s.prompts.length, 2);
});

for (const phase of ['diagnose', 'repair']) {
  test('provider outage preserves the last resumable step during ' + phase, async (t) => {
    const replies =
      phase === 'diagnose' ? [undefined, 'UPGRADE', pin] : ['UPGRADE', undefined, pin];
    const s = setup(t, ...replies);
    await assert.rejects(prepareRepair(s), /interrupted/);
    assert.equal(existsSync(s.patch), false);
    const state = JSON.parse(read(join(s.dir, 'checkpoint.json')));
    assert.deepEqual(state.nextNodeIds, [phase]);
    const journal = read(join(s.dir, 'trace.jsonl'));
    assert.match(journal, /"phase":"failed"/);
    assert.doesNotMatch(journal, /Unexpected call/);
    assert.equal((await prepareRepair(s)).verdict, 'PROPOSE');
    assert.equal(s.prompts.length, 3);
  });
}
