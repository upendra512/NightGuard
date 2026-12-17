import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../src/provider.mjs';
import { decide } from '../src/decide.mjs';

const facts = { file: '.nvmrc', current: '22.9.0', minimum: '22.18.0' };
test('strict handoff ignores arbitrary model output', () => {
  for (const value of [false, {}, '', 'UPGRADE extra', '22.18.0\nsecond line', 'Use 22.18.0']) {
    assert.equal(normalize(value), 'INVALID');
  }
  for (const value of ['UPGRADE', 'KEEP', '22.18.0']) assert.equal(normalize(value + '\n'), value);
});
test('a maintainer receives a patch only when both checks agree', () => {
  assert.deepEqual(decide(facts, 'UPGRADE', '22.18.0'), {
    verdict: 'PROPOSE',
    proposed: '22.18.0',
    verified: true,
  });
  assert.equal(decide(facts, 'KEEP', '22.18.0').verdict, 'REVIEW');
  assert.equal(decide(facts, 'UPGRADE', '22.17.9').verdict, 'REVIEW');
  assert.equal(decide(facts, 'UPGRADE', '22.18.1').verdict, 'REVIEW');
  assert.equal(decide(facts, 'UPGRADE', '22.18.0\nBAD').verdict, 'BLOCK');
  const newer = { ...facts, current: '24.2.1' };
  assert.equal(decide(newer, 'KEEP', '24.2.1').verdict, 'SKIP');
  assert.equal(decide(newer, 'KEEP', '22.18.0').verdict, 'REVIEW');
});

test('a named choice is resolved only against the inspected versions', () => {
  assert.deepEqual(decide(facts, 'UPGRADE', normalize('MINIMUM')), {
    verdict: 'PROPOSE',
    proposed: '22.18.0',
    verified: true,
  });
  assert.equal(decide(facts, 'UPGRADE', normalize('CURRENT')).verdict, 'REVIEW');
  assert.equal(decide(facts, 'KEEP', normalize('MINIMUM')).verdict, 'REVIEW');
  assert.equal(decide(facts, 'UPGRADE', normalize('MINIMUM plus extras')).verdict, 'BLOCK');
  const newer = { ...facts, current: '24.0.0' };
  assert.equal(decide(newer, 'KEEP', normalize('MINIMUM')).verdict, 'REVIEW');
  assert.equal(decide(newer, 'KEEP', normalize('CURRENT')).verdict, 'SKIP');
});

test('action labels cannot bypass version comparison or the file allowlist', () => {
  const newer = { ...facts, current: '24.1.0' };
  assert.deepEqual(decide(facts, 'UPGRADE', 'UPGRADE'), {
    verdict: 'PROPOSE',
    proposed: '22.18.0',
    verified: true,
  });
  assert.deepEqual(decide(newer, 'KEEP', 'KEEP'), {
    verdict: 'SKIP',
    proposed: '24.1.0',
    verified: true,
  });
  for (const input of [facts, newer, { ...facts, current: facts.minimum }]) {
    for (const [diagnosis, action] of [
      ['UPGRADE', 'KEEP'],
      ['KEEP', 'UPGRADE'],
    ]) {
      assert.equal(decide(input, diagnosis, action).verified, false);
    }
  }
  assert.equal(decide(newer, 'UPGRADE', 'UPGRADE').verdict, 'REVIEW');
  assert.equal(decide(facts, 'KEEP', 'KEEP').verdict, 'REVIEW');
  assert.equal(decide({ ...facts, file: '.env' }, 'UPGRADE', 'UPGRADE').verdict, 'BLOCK');
  assert.equal(decide(facts, 'UPGRADE', 'UPGRADE\nsecond line').verdict, 'BLOCK');
});
