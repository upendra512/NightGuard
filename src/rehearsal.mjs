import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
import semver from 'semver';
import { inspect } from './inspector.mjs';
import { authorize } from './policy.mjs';
import { git } from './git.mjs';
import { renderPatch } from './run.mjs';

// This copy contains only validated facts. Never run a target's package scripts.
export function rehearse(facts, proposed) {
  const candidate = { ...facts, proposed };
  if (authorize(candidate) !== 'PROPOSE') throw new Error('Rejected candidate');
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-check-'));
  try {
    const range = '>=' + facts.minimum;
    writeFileSync(join(dir, facts.file), facts.current + '\n');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ engines: { node: range } }));
    const patch = renderPatch(candidate);
    writeFileSync(join(dir, 'candidate.patch'), patch);
    assert.equal(semver.satisfies(inspect(dir).current, range), false);
    git(['apply', '--check', 'candidate.patch'], dir);
    git(['apply', 'candidate.patch'], dir);
    const after = inspect(dir);
    assert.equal(after.minimum, facts.minimum);
    assert.equal(after.current, proposed);
    assert.equal(semver.satisfies(after.current, range), true);
    git(['apply', '--reverse', 'candidate.patch'], dir);
    assert.equal(readFileSync(join(dir, facts.file), 'utf8'), facts.current + '\n');
    return patch;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
