import { runAgent } from '@future-agi/omega-sdk';
import { FileMemoryStore, createMemoryRecord } from '@future-agi/omega-memory';
import { applyGuard, exercise, guardOptions, guardPattern, TARGET } from './real-repair.mjs';
import { digest } from './repair.mjs';

// Every permitted comparison is against zero. Negative, zero, positive
// partitions cover every integer input, including extreme values.
const signs = [-1, 0, 1];
const comparison = new Map([
  ['<', x => x < 0], ['<=', x => x <= 0], ['>', x => x > 0],
  ['>=', x => x >= 0], ['==', x => x === 0],
]);

export function counterexample(guard) {
  if (!guardOptions.includes(guard)) throw Error('Guard outside audited grammar');
  const [, a, conjunction, b] = guard.match(/^if WINDOW (\S+) 0 (\S+) FIELD (\S+) 0:/);
  for (const window of signs) {
    for (const field of signs) {
      const left = comparison.get(a)(window);
      const right = comparison.get(b)(field);
      const rejects = conjunction === 'or' ? left || right : left && right;
      const shouldReject = window <= 0 || field < 0;
      if (rejects !== shouldReject) return { window, field, rejects, shouldReject };
    }
  }
  return null;
}

// Execute the eight pinned Python regression/control cases for every
// grammar variant, including those the static oracle rejects.
export function auditGrammar(source) {
  if (digest(source) !== TARGET.sourceHash) throw Error('Unapproved source');
  const before = exercise(source);
  const variants = guardOptions.map((guard, index) => {
    const candidate = applyGuard(source, guard);
    const witness = counterexample(guard);
    const checks = exercise(candidate);
    const passing = checks.filter(row => row.pass).length;
    return { index, hash: digest(candidate), passing, exits: checks.map(row => row.status), witness };
  });
  return {
    sourceHash: TARGET.sourceHash, before: before.filter(row => row.pass).length,
    beforeExits: before.map(row => row.status), beforePassing: before.map(row => row.pass),
    variants, runtimeSurvivors: variants.filter(row => row.passing === 8).map(row => row.index),
    semanticSurvivors: variants.filter(row => row.witness === null).map(row => row.index),
  };
}

export function validAudit(audit) {
  if (audit.before !== 4 || audit.beforeExits.length !== 8 || audit.beforeExits.some(code => code !== 0) ||
      audit.beforePassing.length !== 8 || !audit.beforePassing.every((pass, index) => pass === (index >= 4))) return false;
  const { runtimeSurvivors, semanticSurvivors, variants } = audit;
  return variants.length === guardOptions.length && runtimeSurvivors.length === 1 &&
    semanticSurvivors.length === 1 && runtimeSurvivors[0] === semanticSurvivors[0] &&
    variants.every(row => (row.passing === 8) === (row.witness === null));
}

async function ask(model, name, prompt) {
  try {
    const result = await runAgent({
      name, instructions: 'Return only the requested format. No tools.',
      model: model.id, tools: [],
    }, prompt, { providers: [model] });
    return result.content;
  } catch { return 'UNAVAILABLE'; }
}

function promptFor(guard, outcome) {
  return 'Evaluate a Python input guard. FIELD is the requested field minus one. ' +
    'The required rejection condition is WINDOW zero or negative OR FIELD negative. ' +
    'A positive WINDOW and FIELD zero or positive must be accepted. ' +
    'Candidate: ' + guard + '. ' +
    'Actual exit codes in order: zero window, negative window, zero requested field, ' +
    'negative requested field, four valid inputs: ' + outcome.exits.join(',') + '. ' +
    'Expected codes: 1,1,1,1,0,0,0,0. Byte-exact sample checks: ' + outcome.passing + '/8. ' +
    'KEEP only if the guard implements both boundaries and all checks pass. ' +
    'REVIEW if it misses an invalid input, rejects a valid input or evidence is uncertain. One word.';
}

const lookup = guard => guardOptions.indexOf(guard);
const controlGuards = [
  'if WINDOW < 0 or FIELD < 0: sys.exit("window and field must be positive integers")',
  'if WINDOW <= 0 or FIELD <= 0: sys.exit("window and field must be positive integers")',
];

// Independent one-shot evaluation. Control labels are never supplied to
// the reviewer. An all-KEEP or all-REVIEW model cannot approve this panel.
// Prior HOLD records belong to the earlier protocol and remain unchanged.
export async function reviewArena({ source, writer, reviewer, memoryPath, emit = () => {} }) {
  if (!writer || !reviewer || writer === reviewer || writer.id === reviewer.id)
    throw Error('Separate reviewer provider required');
  const audit = auditGrammar(source);
  emit({ stage: 'grammar', ...audit });
  if (!validAudit(audit)) return { verdict: 'HOLD', reason: 'ORACLE_RUNTIME_DISAGREEMENT' };
  const response = await ask(writer, 'Bounded source writer',
    'Write one Python guard. WINDOW is the requested window size; FIELD is the requested field minus one. ' +
    'Reject WINDOW zero or negative OR FIELD negative; accept WINDOW=1 and FIELD=0. ' +
    'Return only one Python if statement calling sys.exit("window and field must be positive integers").');
  const candidate = typeof response === 'string' && guardPattern.test(response) ? lookup(response) : -1;
  emit({ stage: 'writer', index: candidate, unavailable: response === 'UNAVAILABLE' });
  if (!audit.semanticSurvivors.includes(candidate)) return { verdict: 'HOLD', reason: 'WRITER_NOT_EQUIVALENT' };
  const panel = [lookup(controlGuards[0]), candidate, lookup(controlGuards[1])];
  const outcomes = [];
  for (const index of panel) {
    const raw = await ask(reviewer, 'Independent guard assessor', promptFor(guardOptions[index], audit.variants[index]));
    const opinion = ['KEEP', 'REVIEW', 'UNAVAILABLE'].includes(raw) ? raw : 'INVALID';
    const expected = audit.semanticSurvivors.includes(index) ? 'KEEP' : 'REVIEW';
    const row = { stage: 'challenge', index, opinion, expected };
    outcomes.push(row);
    emit(row);
  }
  const calibrated = outcomes.every(row => row.opinion === row.expected);
  const content = JSON.stringify({ source: audit.sourceHash, candidateHash: audit.variants[candidate].hash,
    opinions: outcomes.map(({ index, opinion }) => ({ index, opinion })), calibrated });
  const memory = await new FileMemoryStore(memoryPath).put(createMemoryRecord({
    scope: 'user', ownerId: 'nightguard-arena', content, tags: ['repair-arena'], importance: 0.9,
  }));
  const recalled = await new FileMemoryStore(memoryPath).get(memory.id, { identity: { ownerId: 'nightguard-arena' } });
  const memoryOk = recalled?.content === content;
  emit({ stage: 'memory', recalled: memoryOk });
  if (!calibrated || !memoryOk)
    return { verdict: 'HOLD', reason: calibrated ? 'MEMORY_NOT_RECALLED' : 'PANEL_NOT_CALIBRATED' };
  // Separate empirical evidence, not a publication receipt.
  return { verdict: 'CALIBRATED', candidateHash: audit.variants[candidate].hash, panelSize: panel.length };
}
