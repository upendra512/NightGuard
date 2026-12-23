import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runAgent } from '@future-agi/omega-sdk';
import { FileMemoryStore, createMemoryRecord } from '@future-agi/omega-memory';
import { digest } from './repair.mjs';
import { atomicWrite } from './storage.mjs';

// Narrow, explicitly authorized pilot. No arbitrary target, command, path or code execution.
export const TARGET = Object.freeze({
  repo: 'upendra512/bitcoinops.github.io',
  base: '7608647caa25675c56859439098c1f1eb9095e37',
  path: '_contrib/stats/moving-average.py',
  sourceHash: 'fe848a8719b185a50575b986d94ebcd9dd7dcad8331b79beabfa972023018af5',
});
const anchor = 'FIELD=int(sys.argv[2]) - 1\n';
const diagnostic = 'window and field must be positive integers';
const data = '2 5\n3 9\n4 7\n';
const cases = [
  ['zero window', '0', '1', null], ['negative window', '-1', '1', null],
  ['zero field', '2', '0', null], ['negative field', '2', '-1', null],
  ['window one', '1', '1', '2 5 2.0\n3 9 3.0\n4 7 4.0\n'],
  ['window two first field', '2', '1', '2 5\n3 9 2.5\n4 7 3.5\n'],
  ['window two second field', '2', '2', '2 5\n3 9 7.0\n4 7 8.0\n'],
  ['window larger than input', '4', '1', data],
];
const comparisons=['<','<=','>','>=','=='];
export const guardOptions=Object.freeze(comparisons.flatMap(a=>['or','and'].flatMap(c=>comparisons.map(b=>
  'if WINDOW '+a+' 0 '+c+' FIELD '+b+' 0: sys.exit("window and field must be positive integers")'))));
export const guardPattern = /^if WINDOW (?:<|<=|>|>=|==) 0 (?:or|and) FIELD (?:<|<=|>|>=|==) 0: sys\.exit\("window and field must be positive integers"\)$/;
export function applyGuard(source, guard) {
  if (digest(source) !== TARGET.sourceHash || !guardPattern.test(guard)) throw Error('Unapproved source or guard');
  return source.replace(anchor, anchor + guard + '\n');
}

function passedSample(status, stdout, stderr, output) {
  return output === null
    ? status === 1 && stdout === '' && stderr === diagnostic + '\n'
    : status === 0 && stdout === output && stderr === '';
}

// Local checkpoint files are not a trusted substitute for complete test data.
// A source-bound receipt must include all eight named sample outcomes. This
// detects stale/mismatched or malformed receipts without redoing a finished
// check. It is not a signature against a malicious filesystem owner.
export function validSampleRows(rows) {
  return Array.isArray(rows) && rows.length === cases.length && cases.every(([name, , , output], i) => {
    const row = rows[i];
    return row?.name === name && row.regression === (output === null) &&
      (Number.isInteger(row.status) || row.status === null) &&
      typeof row.stdout === 'string' && row.stdout.length <= 32768 &&
      typeof row.stderr === 'string' && row.stderr.length <= 32768 &&
      row.pass === passedSample(row.status, row.stdout, row.stderr, output);
  });
}

export function exercise(source) {
  // Only the pinned source or a grammar-constrained insertion into that source is executable.
  const line = source.split('\n').find(l => guardPattern.test(l));
  if (digest(source) !== TARGET.sourceHash &&
      (!line || digest(source.replace(anchor + line + '\n', anchor)) !== TARGET.sourceHash))
    throw Error('Unapproved test input');
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-real-'));
  try {
    const file = join(dir, 'moving-average.py');
    writeFileSync(file, source, { mode: 0o600 });
    return cases.map(([name, window, field, output]) => {
      const p = spawnSync('/usr/bin/python3', ['-I', '-B', file, window, field], {
        cwd: dir, env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
        input: data, encoding: 'utf8', timeout: 5000, maxBuffer: 32768,
      });
      const pass = passedSample(p.status, p.stdout, p.stderr, output);
      return { name, regression: output === null, status: p.status, stdout: p.stdout ?? '',
        stderr: p.stderr ?? '', pass };
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function baselineFailed(rows) {
  return rows.every(r => r.regression ? !r.pass && r.status === 0 : r.pass);
}
async function opinion(model, name, prompt, writer = false) {
  try {
    const raw = (await runAgent({name, instructions:'Follow the exact output contract. No tools.',
      model:model.id, tools:[]}, prompt, {providers:[model]})).content;
    const allowed=writer ? guardOptions : ['UPGRADE','KEEP','REVIEW'];
    return allowed.find(value=>value===raw) ?? 'INVALID';
  } catch { return 'UNAVAILABLE'; }
}

function receipt(dir, event, value) {
  const path = join(dir, event + '.json');
  if (existsSync(path)) {
    const old = JSON.parse(readFileSync(path, 'utf8'));
    if (JSON.stringify(old) !== JSON.stringify(value)) throw Error('Receipt mismatch: ' + event);
    return old;
  }
  atomicWrite(path, JSON.stringify(value, null, 2) + '\n');
  return value;
}
async function once(dir, stage, run) {
  const path = join(dir, stage + '.json');
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  return receipt(dir, stage, await run());
}
async function checkedOnce(dir, stage, source, check) {
  const sourceHash = digest(source);
  const record = await once(dir, stage, () => ({ sourceHash, rows: check(source) }));
  if (record?.sourceHash !== sourceHash || !validSampleRows(record?.rows))
    throw Error('Invalid or stale check receipt: ' + stage);
  return record.rows;
}
async function remember(dir, content) {
  const path = join(dir, 'memory.json');
  const saved = await once(dir, 'memory-recall', async () => {
    const record = await new FileMemoryStore(path).put(createMemoryRecord({
      scope:'user', ownerId:'nightguard-pilot', content, tags:['verified-repair'], importance:0.9,
    }));
    // A new instance must retrieve the exact bounded record from disk.
    const persisted = await new FileMemoryStore(path).get(record.id, {identity:{ownerId:'nightguard-pilot'}});
    return {id:record.id, recalled:persisted?.content === content, content};
  });
  if (saved?.recalled !== true || saved.content !== content || typeof saved.id !== 'string')
    return { ...saved, recalled: false };
  const persisted = await new FileMemoryStore(path).get(saved.id, {identity:{ownerId:'nightguard-pilot'}});
  return { ...saved, recalled: persisted?.content === content };
}

export async function repairReal({ source, dir, model, reviewer = model, emit = () => {}, check = exercise }) {
  if (digest(source) !== TARGET.sourceHash) throw Error('Target bytes differ from authorized base');
  mkdirSync(dir, { recursive:true, mode:0o700 });
  receipt(dir, 'target', TARGET);
  const before = await checkedOnce(dir,'before',source,check);
  emit({stage:'before', rows:before});
  if (!baselineFailed(before)) return {verdict:'HOLD', reason:'baseline not reproduced', target:TARGET};
  const diagnosis = await once(dir, 'diagnosis', () => opinion(model, 'Independent defect triage',
    'The script accepts WINDOW=0 and FIELD=0, resulting in invalid moving averages and negative indexing. '
    + 'Both arguments are documented positive integers. Four invalid inputs returned exit 0; four valid controls pass. '
    + 'Choose UPGRADE when a guard is required; KEEP if behavior is correct; REVIEW if uncertain. One word.'));
  emit({stage:'diagnosis', diagnosis});
  if (diagnosis !== 'UPGRADE') return {verdict:'HOLD',reason:'triage did not authorize repair',target:TARGET};
  for(let attempt=1; attempt<=2; attempt++) {
    const guard = await once(dir, 'writer-'+attempt, () => opinion(model, 'Bounded Python source writer',
      'Write one Python guard. WINDOW is the requested window size; FIELD is the 1-based requested field MINUS one. '
      + 'Reject WINDOW zero or negative OR FIELD negative; accept WINDOW=1 and FIELD=0. '
      + 'Return only one Python if statement calling sys.exit("window and field must be positive integers"). '
      + (attempt===2?'Previous proposal did not pass all cases; carefully check the two boundaries.':''), true));
    emit({stage:'writer', attempt, guard});
    if (typeof guard !== 'string' || !guardPattern.test(guard)) continue;
    const candidate = applyGuard(source, guard);
    const after = await checkedOnce(dir,'after-'+attempt,candidate,check);
    emit({stage:'after', attempt, rows:after, candidateHash:digest(candidate)});
    if (!after.every(r=>r.pass)) continue;
    const review = await once(dir, 'review-'+attempt, () => opinion(reviewer, 'Independent source and regression reviewer',
      'Check the candidate, not the writer. Original arguments are WINDOW and FIELD+1. '
      + 'A correct guard rejects WINDOW<=0 OR FIELD<0; WINDOW=1 FIELD=0 must be valid. '
      + 'Actual candidate: ' + guard + '. '
      + 'Expected exit codes for zero/negative window, zero/negative field, then four valid controls: 1,1,1,1,0,0,0,0. '
      + 'Observed: ' + after.map(r=>r.status).join(',') + '. '
      + 'Byte-exact sample checks passed: ' + after.filter(r=>r.pass).length + '/8. '
      + 'Choose KEEP if this exact guard and test results match; REVIEW otherwise. The draft is not a merge. One word.'));
    emit({stage:'review', attempt, review});
    if (review !== 'KEEP') return {verdict:'HOLD',reason:'independent reviewer did not approve',target:TARGET};
    const memory = await remember(dir, 'Moving average repair: four regression checks fail before; eight checks pass after. '
      + 'Independent reviewer KEEP. Draft only; external CI and Sonar not established.');
    emit({stage:'memory', memory});
    if (!memory.recalled) return {verdict:'HOLD',reason:'durable memory recall failed',target:TARGET};
    const result={verdict:'DRAFT', target:TARGET, attempt, guard, candidateHash:digest(candidate),
      beforePassed:before.filter(r=>r.pass).length, afterPassed:after.filter(r=>r.pass).length, review,
      memory:memory.id, conditions:['recheck target base before writing','draft only','external CI and Sonar not established']};
    receipt(dir,'decision',result);
    atomicWrite(join(dir,'candidate.py'),candidate);
    return result;
  }
  return {verdict:'HOLD',reason:'bounded attempts exhausted',target:TARGET};
}
