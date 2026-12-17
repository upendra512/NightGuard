import { coverage } from './coverage.mjs';
import { isRevision } from './sonar.mjs';

const minute = 60000;
const tolerance = 30000;

function requireEvidence(ok) {
  if (!ok) throw new Error('Incomplete or inconsistent observation journal');
}

function validateTiming(record, initialTime, previousTime) {
  const now = Date.parse(record.time);
  requireEvidence(Number.isSafeInteger(now) && now >= previousTime);
  requireEvidence(Number.isSafeInteger(record.elapsedMs) && record.elapsedMs >= 0);
  requireEvidence(Math.abs(now - initialTime - record.elapsedMs) < tolerance);
  return now;
}

function checkSeries(events) {
  const first = events[0];
  const last = events.at(-1);
  requireEvidence(first.event === 'start' && last.event === 'finish');
  requireEvidence(Number.isSafeInteger(first.durationMs) && first.durationMs > 0);
  requireEvidence(first.intervalMs === 10 * minute && last.elapsedMs >= first.durationMs);
  const start = Date.parse(first.time);
  let prev = start;
  const observations = [];
  for (const row of events.slice(1)) {
    prev = validateTiming(row, start, prev);
    if (row.event === 'observation') observations.push(row);
  }
  requireEvidence(observations.length === last.attempts && observations.length >= 2);
  const successes = observations.filter((r) => r.ok === true);
  requireEvidence(successes.length === last.successes && successes.length >= 2);
  requireEvidence(
    observations.every((r, i) => r.index === i + 1 && ['KEEP', 'REVIEW'].includes(r.decision)),
  );
  const end = Date.parse(last.time);
  const times = [start, ...successes.map((r) => Date.parse(r.time)), end];
  const largestGapMs = Math.max(...times.slice(1).map((time, i) => time - times[i]));
  return { start, end: Math.min(end, start + last.elapsedMs), largestGapMs, observations };
}

// A timing check of journals from the same Actions run, not a proof of identity.
export function audit(series, revision) {
  requireEvidence(isRevision(revision));
  const modes = ['ci', 'packages', 'full'];
  const windows = modes.map((mode) => {
    const records = series[mode];
    requireEvidence(Array.isArray(records) && records.length > 0);
    requireEvidence(records.every((r) => r.revision === revision && r.mode === mode));
    return checkSeries(records);
  });
  const timing = coverage(windows);
  const largestGapMs = Math.max(...windows.map((w) => w.largestGapMs));
  const observations = windows
    .flatMap((w) => w.observations)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const complete =
    timing.gaps === 0 && timing.longestMs >= 360 * minute && largestGapMs <= 25 * minute;
  return { revision, ...timing, largestGapMs, complete, observations };
}
