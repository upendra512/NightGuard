import { runAgent } from '@future-agi/omega-sdk';

async function review(model, name, prompt, clear) {
  const result = await runAgent(
    { name, instructions: 'Review only the supplied evidence.', model: model.id, tools: [] },
    prompt,
    { providers: [model] },
  );
  const advice = ['KEEP', 'REVIEW'].includes(result.content) ? result.content : 'INVALID';
  const decision = clear && advice === 'KEEP' ? 'KEEP' : 'REVIEW';
  return { advice, decision };
}

export async function reviewCI(model, { conclusion, gate, changed }) {
  if (
    !['success', 'failure', 'cancelled', 'pending', 'unknown'].includes(conclusion) ||
    !['PASS', 'FAIL', 'MISSING', 'STALE', 'UNKNOWN'].includes(gate) ||
    typeof changed !== 'boolean'
  )
    throw new TypeError('Invalid build evidence');
  const prompt =
    'Output exactly one word, KEEP for successful tests with PASS and no change, REVIEW otherwise. No explanation or code. Tests: ' +
    conclusion +
    '. Gate: ' +
    gate +
    '. Revision changed: ' +
    changed +
    '. Your one-word classification:';
  return review(
    model,
    'CI reviewer',
    prompt,
    conclusion === 'success' && gate === 'PASS' && !changed,
  );
}

export async function reviewPackages(model, changes) {
  if (
    !changes.length ||
    !changes.every((c) => ['major', 'minor', 'patch', 'current', 'ahead', 'unknown'].includes(c))
  ) {
    throw new TypeError('Invalid release evidence');
  }
  const prompt =
    'Classify package states. Respond with one word and no explanation. Example: major, current → REVIEW. Example: current, current → KEEP. Use REVIEW if any state is not current. If all are current use KEEP. Package states: ' +
    changes.join(', ') +
    '. Your one-word classification:';
  return review(
    model,
    'Release reviewer',
    prompt,
    changes.every((c) => c === 'current'),
  );
}
