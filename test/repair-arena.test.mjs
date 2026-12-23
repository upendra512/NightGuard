import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { counterexample, auditGrammar, validAudit, reviewArena } from '../src/repair-arena.mjs';
import { guardOptions, TARGET } from '../src/real-repair.mjs';
import { auditArenaReceipt } from '../src/arena-receipt.mjs';
import { pinnedSource, localArena, liveArena } from '../scripts/repair-arena.mjs';

const source = readFileSync(new URL('../examples/real-repair/moving-average.py', import.meta.url), 'utf8');
const good = 'if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
function model(id, replies, prompts = []) {
  return { id, supports: ['text'], async generate({ messages }) {
    prompts.push(messages.at(-1).content);
    const response = replies.shift();
    if (response === null) throw Error('controlled failure');
    return { content: response };
  } };
}
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-arena-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('finite sign abstraction uniquely proves the guard and supplies 49 counterexamples', () => {
  assert.equal(guardOptions.length, 50);
  assert.deepEqual(guardOptions.filter(guard => counterexample(guard) === null), [good]);
  for (const guard of guardOptions.filter(value => value !== good)) {
    const witness = counterexample(guard);
    assert.notEqual(witness.rejects, witness.shouldReject);
    assert.equal(witness.shouldReject, witness.window <= 0 || witness.field < 0);
  }
  assert.throws(() => counterexample('print(1)'), /outside/);
  assert.throws(() => auditGrammar(source + ' '), /Unapproved/);
});

test('all 50 actual Python mutants and 8 original cases agree with the oracle', () => {
  const audit = localArena(source);
  assert.equal(audit.passed, true);
  const archived = JSON.parse(readFileSync(new URL('../runs/repair-arena-2026-12-23-local/matrix.json', import.meta.url), 'utf8'));
  assert.deepEqual(audit, archived);
  assert.equal(audit.variants.length, 50);
  assert.deepEqual(audit.beforePassing, [false, false, false, false, true, true, true, true]);
  assert.deepEqual(audit.runtimeSurvivors, [guardOptions.indexOf(good)]);
  assert.deepEqual(audit.semanticSurvivors, audit.runtimeSurvivors);
  for (const variant of audit.variants) {
    assert.equal(variant.exits.length, 8);
    assert.equal(variant.witness === null, variant.passing === 8);
  }
  for (const change of [
    x => x.before = 8, x => x.beforeExits = [0], x => x.beforeExits[7] = 1,
    x => x.beforePassing = [], x => x.beforePassing[0] = true, x => x.variants.pop(),
    x => x.runtimeSurvivors = [], x => x.semanticSurvivors = [], x => x.semanticSurvivors = [0],
    x => x.variants[0].passing = 8,
  ]) {
    const copy = structuredClone(audit);
    change(copy);
    assert.equal(validAudit(copy), false);
  }
});

test('independent blind panel requires BOTH negative controls, candidate and durable memory', async t => {
  const dir = folder(t);
  const prompts = [], events = [];
  const result = await liveArena({ source, dir,
    writer: model('writer', [good]), reviewer: model('reviewer', ['REVIEW', 'KEEP', 'REVIEW'], prompts),
    emit: row => events.push(row) });
  assert.equal(result.verdict, 'CALIBRATED');
  assert.equal(result.panelSize, 3);
  assert.deepEqual(events.map(row => row.stage), ['grammar', 'writer', 'challenge', 'challenge', 'challenge', 'memory', 'decision']);
  assert.equal(events.at(-2).recalled, true);
  assert.deepEqual(events.filter(row => row.stage === 'challenge').map(row => row.opinion), ['REVIEW', 'KEEP', 'REVIEW']);
  assert.equal(prompts.length, 3);
  assert.ok(prompts[1].includes(good));
  assert.ok(prompts.every(prompt => !prompt.includes('negative control') && prompt.includes('Actual exit codes')));
  const journal = readFileSync(join(dir, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(journal, events);
  const matrix = JSON.parse(readFileSync(new URL('../runs/repair-arena-2026-12-23-local/matrix.json', import.meta.url), 'utf8'));
  assert.deepEqual(auditArenaReceipt(journal, matrix), {complete:true,verdict:'CALIBRATED',matched:3,total:3,recalled:true});
  for (const change of [
    rows => rows[0].variants[0].passing = 8,
    rows => rows[1].index = 0,
    rows => rows[2].expected = 'KEEP',
    rows => rows[2].opinion = 'KEEP',
    rows => rows[3].index = 0,
    rows => rows[5].recalled = false,
    rows => rows[6].candidateHash = 'forged',
    rows => rows[6].panelSize = 2,
    rows => rows[6].time = '1970-01-01T00:00:00Z',
    rows => rows.pop(),
  ]) {
    const copy = structuredClone(journal); change(copy);
    assert.throws(() => auditArenaReceipt(copy, matrix));
  }
  const held = structuredClone(journal);
  held[2].opinion = 'KEEP';
  held[6] = {time:held[6].time,stage:'decision',verdict:'HOLD',reason:'PANEL_NOT_CALIBRATED'};
  assert.deepEqual(auditArenaReceipt(held,matrix),{complete:true,verdict:'HOLD',matched:2,total:3,recalled:true});
  const lost = structuredClone(journal);
  lost[5].recalled = false;
  lost[6] = {time:lost[6].time,stage:'decision',verdict:'HOLD',reason:'MEMORY_NOT_RECALLED'};
  assert.equal(auditArenaReceipt(lost,matrix).recalled,false);
  const wrong = [journal[0], {...journal[1], index: -1, unavailable: true},
    {time:journal[6].time,stage:'decision',verdict:'HOLD',reason:'WRITER_NOT_EQUIVALENT'}];
  assert.equal(auditArenaReceipt(wrong,matrix).total,0);
  assert.equal(auditArenaReceipt([{time:journal[0].time,stage:'decision',verdict:'HOLD',reason:'EXECUTION_FAILED'}],matrix).complete,false);
  await assert.rejects(liveArena({ source, dir, writer: model('writer', []), reviewer: model('reviewer', []), emit: () => {} }), /EEXIST/);
});

test('unanimous KEEP cannot bypass negative controls; the raw panel is retained', async t => {
  const events = [];
  const result = await reviewArena({ source, writer: model('writer', [good]),
    reviewer: model('reviewer', ['KEEP', 'KEEP', 'KEEP']),
    memoryPath: join(folder(t), 'memory.json'), emit: row => events.push(row) });
  assert.deepEqual(result, { verdict: 'HOLD', reason: 'PANEL_NOT_CALIBRATED' });
  assert.equal(events.filter(row => row.stage === 'challenge').length, 3);
  assert.equal(events.at(-1).recalled, true);
});

test('reviewer dissent, malformed output and unavailable endpoint cannot approve', async t => {
  const rows = [];
  const result = await reviewArena({ source, writer: model('writer', [good]),
    reviewer: model('reviewer', [null, 'REVIEW', 'unexpected']),
    memoryPath: join(folder(t), 'memory.json'), emit: row => rows.push(row) });
  assert.equal(result.verdict, 'HOLD');
  assert.deepEqual(rows.filter(row => row.stage === 'challenge').map(row => row.opinion), ['UNAVAILABLE', 'REVIEW', 'INVALID']);
});

test('incorrect writer stops before reviewer and same-provider identity is prohibited', async t => {
  const dir = folder(t);
  const calls = [];
  const shared = model('shared', []);
  await assert.rejects(reviewArena({ source, writer: shared, reviewer: shared, memoryPath: join(dir, 'memory.json') }), /Separate/);
  const result = await reviewArena({ source, writer: model('writer', ['invalid']),
    reviewer: model('reviewer', [], calls), memoryPath: join(dir, 'memory.json') });
  assert.deepEqual(result, { verdict: 'HOLD', reason: 'WRITER_NOT_EQUIVALENT' });
  assert.equal(calls.length, 0);
});

test('pinned live source avoids redirects and rejects unavailable bytes', async t => {
  assert.equal(await pinnedSource(async (url, options) => {
    assert.ok(url.includes(TARGET.base)); assert.equal(options.redirect, 'error');
    return { ok: true, text: async () => source };
  }), source);
  await assert.rejects(pinnedSource(async () => ({ ok: false })), /unavailable/);
  const dir = folder(t);
  const events = [];
  await assert.rejects(liveArena({ source: 'wrong', dir, writer: model('writer', []),
    reviewer: model('reviewer', []), emit: row => events.push(row) }), /Unapproved/);
  assert.deepEqual(events.map(({ stage, verdict, reason }) => ({ stage, verdict, reason })),
    [{ stage: 'decision', verdict: 'HOLD', reason: 'EXECUTION_FAILED' }]);
});
