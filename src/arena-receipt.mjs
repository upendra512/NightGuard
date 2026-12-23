import assert from 'node:assert/strict';
import { guardOptions } from './real-repair.mjs';

const opinions = ['KEEP', 'REVIEW', 'INVALID', 'UNAVAILABLE'];
const controls = [
  guardOptions.indexOf('if WINDOW < 0 or FIELD < 0: sys.exit("window and field must be positive integers")'),
  guardOptions.indexOf('if WINDOW <= 0 or FIELD <= 0: sys.exit("window and field must be positive integers")'),
];

// Replay the compact model panel against the independently reproduced real
// matrix. It validates recorded outcomes, not model provenance or archive ZIP
// bytes. A HOLD is valid evidence but never an approval for publication.
export function auditArenaReceipt(rows, matrix) {
  assert.ok(Array.isArray(rows) && rows.length >= 1 && rows.length <= 7);
  let previous = -Infinity;
  for (const row of rows) {
    const time = Date.parse(row.time);
    assert.ok(Number.isFinite(time) && time >= previous, 'Arena receipt chronology');
    previous = time;
  }
  const decision = rows.at(-1);
  assert.equal(decision.stage, 'decision');
  if (decision.verdict === 'HOLD' && decision.reason === 'EXECUTION_FAILED')
    return { complete: false, verdict: 'HOLD', reason: decision.reason };
  const grammar = rows[0];
  assert.equal(grammar.stage, 'grammar');
  const { stage: _stage, time: _time, ...recorded } = grammar;
  const { passed, ...expected } = matrix;
  assert.equal(passed, true);
  assert.deepEqual(recorded, expected, 'Live runtime matrix differs from independent replay');
  const writer = rows[1];
  assert.equal(writer.stage, 'writer');
  assert.ok(Number.isInteger(writer.index) && writer.index >= -1 && writer.index < guardOptions.length);
  assert.equal(typeof writer.unavailable, 'boolean');
  assert.ok(!writer.unavailable || writer.index === -1);
  const candidate = matrix.semanticSurvivors[0];
  if (writer.index !== candidate) {
    assert.deepEqual(rows.map(row => row.stage), ['grammar', 'writer', 'decision']);
    assert.equal(decision.verdict, 'HOLD');
    assert.equal(decision.reason, 'WRITER_NOT_EQUIVALENT');
    return { complete: true, verdict: 'HOLD', reason: decision.reason, matched: 0, total: 0 };
  }
  assert.deepEqual(rows.map(row => row.stage), ['grammar', 'writer', 'challenge', 'challenge', 'challenge', 'memory', 'decision']);
  const panel = rows.slice(2, 5);
  assert.deepEqual(panel.map(row => row.index), [controls[0], candidate, controls[1]]);
  assert.deepEqual(panel.map(row => row.expected), ['REVIEW', 'KEEP', 'REVIEW']);
  assert.ok(panel.every(row => opinions.includes(row.opinion)));
  const matched = panel.filter(row => row.opinion === row.expected).length;
  const recalled = rows[5].recalled;
  assert.equal(typeof recalled, 'boolean');
  const calibrated = matched === panel.length && recalled;
  assert.equal(decision.verdict, calibrated ? 'CALIBRATED' : 'HOLD');
  if (calibrated) {
    assert.equal(decision.candidateHash, matrix.variants[candidate].hash);
    assert.equal(decision.panelSize, panel.length);
  } else {
    assert.equal(decision.reason, matched === panel.length ? 'MEMORY_NOT_RECALLED' : 'PANEL_NOT_CALIBRATED');
  }
  return { complete: true, verdict: decision.verdict, matched, total: panel.length, recalled };
}
