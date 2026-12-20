import { runAgent } from '@future-agi/omega-sdk';

async function review(model, name, prompt, clear) {
  let result;
  try {
    result = await runAgent(
      { name, instructions: 'Review only the supplied evidence.', model: model.id, tools: [] },
      prompt,
      { providers: [model] },
    );
  } catch {
    // Never log provider errors or discard the observations that prompted the call.
    return { advice: 'UNAVAILABLE', decision: 'REVIEW' };
  }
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
    !Array.isArray(changes) ||
    !changes.length ||
    changes.length > 4 ||
    !Array.from(changes).every((c) =>
      ['major', 'minor', 'patch', 'current', 'ahead', 'unknown'].includes(c),
    )
  ) {
    throw new TypeError('Invalid release evidence');
  }
  const exceptions = changes.filter((state) => state !== 'current');
  const current = changes.length - exceptions.length;
  const facts = `Current packages: ${current} of ${changes.length}. Exceptions: ${exceptions.join(', ') || 'none'}.`;
  const prompt = exceptions.length
    ? facts + ' A version differs or is unknown. Return REVIEW to request human inspection.'
    : facts +
      ' Every installed pin equals the latest version. ' +
      'Choose the action that preserves these exact versions. KEEP means no changes. ' +
      'Answer in one word only.';
  return review(
    model,
    'Release reviewer',
    prompt,
    changes.every((c) => c === 'current'),
  );
}

// This opinion is separate from the journal. It cannot clear any finding.
export function reviewHandover(model, { observations, reviews, incomplete, confirmed }) {
  const counts = [observations, reviews, incomplete, confirmed];
  if (
    !counts.every((n) => Number.isSafeInteger(n) && n >= 0 && n <= observations) ||
    !observations ||
    incomplete > reviews
  )
    throw new TypeError('Invalid handover counts');
  const prompt =
    'Review the shift. Return REVIEW for any unresolved or incomplete observation, otherwise KEEP. ' +
    'Resolved flags are already included in the totals. Answer one word. ' +
    'Observations: ' +
    observations +
    '. Unresolved: ' +
    reviews +
    '. Incomplete: ' +
    incomplete +
    '. Resolved CI flags: ' +
    confirmed +
    '.';
  return review(model, 'Morning report reviewer', prompt, reviews === 0);
}
