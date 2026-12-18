import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './run.mjs';
import { inspect } from './inspector.mjs';
import { latest } from './github.mjs';
import { isRevision, sonarGate } from './sonar.mjs';
import { releases } from './registry.mjs';
import { reviewCI, reviewPackages } from './crew.mjs';
import { summary } from './summary.mjs';
import { atomicWrite } from './storage.mjs';
import { watch } from './watch.mjs';

function explainReview(name, review, reasons) {
  if (review.advice === 'INVALID') reasons.push(name + ' reviewer returned invalid advice');
  else if (review.decision !== 'KEEP' && !reasons.length)
    reasons.push(name + ' reviewer flagged clear checks');
}

async function buildReview({ repo, revision, project, model, get, token }) {
  const { sha, ci } = await latest(repo, get, token);
  const { status: gate, analysisId } = await sonarGate(project, sha, get);
  const changed = sha !== revision;
  const review = await reviewCI(model, { conclusion: ci, gate, changed });
  const reasons = [];
  if (changed) reasons.push('main moved');
  if (ci !== 'success') reasons.push('CI ' + ci);
  if (gate !== 'PASS') reasons.push('Sonar ' + gate);
  explainReview('CI', review, reasons);
  return { sha, ci, gate, analysisId, changed, review, reasons };
}

async function packageReview({ dependencies, get, model }) {
  const packages = await releases(dependencies, get);
  const states = packages.map((p) => p.change);
  const updates = states.filter((c) => ['major', 'minor', 'patch'].includes(c)).length;
  const review = await reviewPackages(model, states);
  const reasons = [];
  if (updates) reasons.push('new releases');
  if (states.includes('ahead')) reasons.push('pin ahead of registry');
  if (states.includes('unknown')) reasons.push('registry unavailable');
  explainReview('release', review, reasons);
  return { packages, updates, review, reasons };
}

async function pinReview({ root, state, model }) {
  const { fingerprint, current, minimum } = inspect(root);
  // No choice of pin exists when the two allowed values are identical.
  if (current === minimum) return { pin: 'SKIP', fingerprint, reasons: [] };
  const dir = join(state, fingerprint);
  const pin = await run({ root, dir, model });
  return {
    pin: pin.verdict,
    fingerprint,
    reasons: pin.verdict === 'SKIP' && pin.verified ? [] : ['inspect Node pin'],
  };
}

export async function observe(settings) {
  const { mode, revision } = settings;
  if (!['ci', 'packages', 'full'].includes(mode) || !isRevision(revision))
    throw new TypeError('Invalid watch configuration');
  const pin = mode === 'full' ? await pinReview(settings) : {};
  const {
    review: ciReview,
    reasons: ciReasons = [],
    ...build
  } = mode === 'packages' ? { sha: revision } : await buildReview(settings);
  const {
    review: pkgReview,
    reasons: pkgReasons = [],
    ...registry
  } = mode === 'ci' ? {} : await packageReview(settings);
  const reasons = [...ciReasons, ...pkgReasons, ...(pin.reasons ?? [])];
  const reviews = [ciReview, pkgReview].filter(Boolean);
  const advice = reviews.map((r) => r.advice).join(' / ');
  if (pin.fingerprint && inspect(settings.root).fingerprint !== pin.fingerprint)
    reasons.push('input changed');
  const decision = reasons.length ? 'REVIEW' : 'KEEP';
  return {
    ...build,
    ...registry,
    pin: pin.pin,
    advice,
    decision,
    reason: reasons.join(', ') || 'checks clear',
  };
}

export async function monitor(settings) {
  const { out, mode, revision, durationMs, intervalMs, clock, sleep, emit = () => {} } = settings;
  mkdirSync(out, { mode: 0o700, recursive: false });
  const rows = [];
  function log(event, details) {
    const record = { time: new Date().toISOString(), event, mode, revision, ...details };
    appendFileSync(join(out, 'events.jsonl'), JSON.stringify(record) + '\n', {
      mode: 0o600,
      flush: true,
    });
    emit(record);
  }
  log('start', { durationMs, intervalMs });
  let pending;
  const result = await watch({
    durationMs,
    intervalMs,
    clock,
    sleep,
    async sweep() {
      pending = await observe(settings);
    },
    log(event, details) {
      if (event === 'sweep-end') {
        const data = details.ok ? pending : { decision: 'REVIEW', reason: 'check interrupted' };
        const row = { time: new Date().toISOString(), mode, ...details, ...data };
        rows.push(row);
        log('observation', row);
        atomicWrite(join(out, 'morning.md'), summary(rows));
      }
      log(event, details);
    },
  });
  log('finish', result);
  return result;
}
