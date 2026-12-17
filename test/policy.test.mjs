import test from 'node:test';
import assert from 'node:assert/strict';
import { isPin, comparePins, authorize } from '../src/policy.mjs';

const proposal = { file: '.nvmrc', current: '20.12.2', minimum: '22.18.0', proposed: '22.18.0' };
test('only exact numeric release triples reach the model', () => {
  for (const value of ['0.0.0', '20.12.2', '9999.0.100']) assert.equal(isPin(value), true);
  for (const value of [
    null,
    22,
    {},
    ['1.2.3'],
    '01.2.3',
    '0.0.00',
    '1.2.3\n',
    '1.2.3 ',
    'v1.2.3',
    '1.2',
    '1.2.3-alpha',
    '10000.0.1',
    '1.2.3\nrun',
  ]) {
    assert.equal(isPin(value), false, JSON.stringify(value));
    assert.throws(() => comparePins(value, '1.2.3'), TypeError);
    assert.throws(() => comparePins('1.2.3', value), TypeError);
  }
});
test('compares components numerically in order', () => {
  assert.equal(comparePins('22.9.0', '22.18.0'), -1);
  assert.equal(comparePins('24.0.1', '22.18.0'), 1);
  assert.equal(comparePins('22.18.0', '22.18.0'), 0);
  assert.equal(comparePins('22.18.9', '22.18.10'), -1);
});
test('proposals are path and value scoped', () => {
  for (const file of ['.nvmrc', '.node-version'])
    assert.equal(authorize({ ...proposal, file }), 'PROPOSE');
  for (const file of ['../.nvmrc', 'package.json', '.github/workflows/test.yml', '.env']) {
    assert.equal(authorize({ ...proposal, file }), 'BLOCK');
  }
  for (const field of ['current', 'minimum', 'proposed'])
    assert.equal(authorize({ ...proposal, [field]: 'x' }), 'BLOCK');
  assert.equal(authorize({ ...proposal, proposed: '25.0.0' }), 'REVIEW');
  for (const current of ['22.18.0', '22.18.1', '24.0.1'])
    assert.equal(authorize({ ...proposal, current }), 'SKIP');
});
