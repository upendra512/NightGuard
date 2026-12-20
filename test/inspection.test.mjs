import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, rmSync, symlinkSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspect } from '../src/inspector.mjs';

function example(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, '.nvmrc'), '22.9.0\n');
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ engines: { node: '>=22.18.0' } }));
  return dir;
}
test('reads a narrow manifest and binds the decision to the exact input', (t) => {
  const dir = example(t);
  const { fingerprint, ...facts } = inspect(dir);
  assert.deepEqual(facts, { file: '.nvmrc', current: '22.9.0', minimum: '22.18.0' });
  assert.match(fingerprint, /^[a-f0-9]{64}$/);
  assert.equal(inspect(dir).fingerprint, fingerprint);
  renameSync(join(dir, '.nvmrc'), join(dir, '.node-version'));
  assert.notEqual(inspect(dir).fingerprint, fingerprint);
  assert.equal(inspect(dir).file, '.node-version');
});
test('ambiguous pins, symlinks, and multiple lines are refused', (t) => {
  const dir = example(t);
  const pin = join(dir, '.nvmrc');
  for (const value of [
    '22.9.0\nother\n',
    '22.9.0\n\n',
    '22.9.0',
    ' 22.9.0\n',
    '01.2.3\n',
    'x'.repeat(40),
  ]) {
    writeFileSync(pin, value);
    assert.throws(() => inspect(dir));
  }
  writeFileSync(pin, '22.9.0\n');
  writeFileSync(join(dir, '.node-version'), '22.9.0\n');
  assert.throws(() => inspect(dir));
  rmSync(pin);
  renameSync(join(dir, '.node-version'), join(dir, 'other'));
  symlinkSync('other', pin);
  assert.throws(() => inspect(dir));
});
test('untrusted manifest content stays out of errors', (t) => {
  const dir = example(t);
  for (const text of [
    'private-sentinel',
    '{"engines":{"node":"^22.9.0"}}',
    '{}',
    ' '.repeat(65537) + '{"engines":{"node":">=22.10.0"}}',
  ]) {
    writeFileSync(join(dir, 'package.json'), text);
    assert.throws(
      () => inspect(dir),
      (err) => !err.message.includes('private-sentinel'),
    );
  }
});

test('reject a manifest symlink outside the selected checkout and non-directory roots', (t) => {
  const dir = example(t);
  const external = example(t);
  rmSync(join(dir, 'package.json'));
  symlinkSync(join(external, 'package.json'), join(dir, 'package.json'));
  assert.throws(() => inspect(dir), /regular input file/);
  assert.throws(() => inspect(join(external, 'package.json')), /checkout directory/);
  assert.throws(() => inspect(''), /checkout directory/);
});

test('writer grammar reads only the operator-selected working directory and refuses path arguments', (t) => {
  const dir = example(t);
  const script = fileURLToPath(new URL('../scripts/writer-grammar.mjs', import.meta.url));
  assert.equal(
    execFileSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' }).trim(),
    'root ::= "22.9.0" | "22.18.0"',
  );
  assert.throws(
    () => execFileSync(process.execPath, [script, dir], { cwd: dir, stdio: 'pipe' }),
    /no file arguments accepted/,
  );
});
