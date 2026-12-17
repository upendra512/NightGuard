import semver from 'semver';
import { authorize, isPin } from './policy.mjs';

function resolvePin(facts, selection) {
  if (selection === 'MINIMUM' || selection === 'UPGRADE') return facts.minimum;
  if (selection === 'CURRENT' || selection === 'KEEP') return facts.current;
  return selection;
}

export function decide(facts, diagnosis, selection) {
  const answer = resolvePin(facts, selection);
  if (!isPin(answer)) return { verdict: 'BLOCK', proposed: 'invalid', verified: false };
  const range = '>=' + facts.minimum;
  const compliant = semver.satisfies(facts.current, range);
  const conflict = ['KEEP', 'UPGRADE'].includes(selection) && selection !== diagnosis;
  const consistent = !conflict && diagnosis === (compliant ? 'KEEP' : 'UPGRADE');
  const verdict = authorize({ ...facts, proposed: answer });
  if (verdict === 'BLOCK') return { verdict, proposed: answer, verified: false };
  if (!consistent || !semver.satisfies(answer, range) || (compliant && answer !== facts.current)) {
    return { verdict: 'REVIEW', proposed: answer, verified: false };
  }
  return { verdict, proposed: answer, verified: verdict === 'SKIP' || verdict === 'PROPOSE' };
}
