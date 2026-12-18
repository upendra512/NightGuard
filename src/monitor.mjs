import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './run.mjs';
import { inspect } from './inspector.mjs';
import { latest, mainHead, sonarCheck } from './github.mjs';
import { isRevision, inspectGate } from './sonar.mjs';
import { releases, reconcileReleases } from './registry.mjs';
import { reviewCI, reviewPackages } from './crew.mjs';
import { summary } from './summary.mjs';
import { atomicWrite } from './storage.mjs';
import { watch } from './watch.mjs';

function explainReview(name, review, reasons) {
  if (review.advice === 'UNAVAILABLE') reasons.push(name + ' reviewer unavailable');
  else if (review.advice === 'INVALID') reasons.push(name + ' reviewer returned invalid advice');
  else if (review.decision !== 'KEEP' && !reasons.length)
    reasons.push(name + ' reviewer flagged clear checks');
}

async function buildReview({ repo, revision, project, model, get, token }) {
  const { sha, ci } = await latest(repo, get, token);
  const { status: gate, ...evidence } = await inspectGate(project, sha, get);
  const changed = sha !== revision;
  const review = await reviewCI(model, { conclusion: ci, gate, changed });
  const reasons = [];
  if (changed) reasons.push('main moved');
  if (ci !== 'success') reasons.push('CI ' + ci);
  if (gate !== 'PASS') reasons.push('Sonar ' + gate);
  const ciReconciled =
    reasons.length === 0 &&
    review.advice === 'REVIEW' &&
    (await sonarCheck({ repo, project, sha, get, token }));
  if (!ciReconciled) explainReview('CI', review, reasons);
  return { sha, ci, gate, ...evidence, changed, review, reasons, ciReconciled };
}

async function packageReview({ dependencies, get, model, lock }) {
  const packages = await releases(dependencies, get);
  const states = packages.map((p) => p.change);
  const updates = states.filter((c) => ['major', 'minor', 'patch'].includes(c)).length;
  const raw = await reviewPackages(model, states);
  const review = reconcileReleases(raw, packages, lock);
  const reasons = [];
  if (updates) reasons.push('new releases');
  if (states.includes('ahead')) reasons.push('pin ahead of registry');
  if (states.includes('unknown')) reasons.push('registry unavailable');
  if (raw.decision === 'KEEP' && review.decision !== 'KEEP') reasons.push('lockfile mismatch');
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

async function confirmRevision(settings, build, reasons) {
  if (build.changed || !build.sha) return;
  try {
    const finalSha = await mainHead(settings.repo, settings.get, settings.token);
    if (finalSha !== settings.revision) {
      build.changed = true;
      build.finalSha = finalSha;
      reasons.push('main moved during review');
    }
  } catch {
    reasons.push('main recheck unavailable');
  }
}

// Keep evidence from the other scopes when a source fails during a full sweep.
async function collect(settings, check, failure) {
  try {
    return await check(settings);
  } catch (error) {
    if (settings.mode !== 'full') throw error;
    return { reasons: [failure], interrupted: true };
  }
}

export async function observe(settings) {
  const { mode, revision } = settings;
  if (!['ci', 'packages', 'full'].includes(mode) || !isRevision(revision))
    throw new TypeError('Invalid watch configuration');
  const pin =
    mode === 'full' ? await collect(settings, pinReview, 'Node inspection interrupted') : {};
  const {
    interrupted: ciInterrupted,
    review: ciReview,
    reasons: ciReasons = [],
    ...build
  } = mode === 'packages'
    ? { sha: revision }
    : await collect(settings, buildReview, 'build check interrupted');
  const {
    interrupted: pkgInterrupted,
    review: pkgReview,
    reasons: pkgReasons = [],
    ...registry
  } = mode === 'ci' ? {} : await collect(settings, packageReview, 'release check interrupted');
  const reasons = [...ciReasons, ...pkgReasons, ...(pin.reasons ?? [])];
  const reviews = [ciReview, pkgReview].filter(Boolean);
  const incomplete = Boolean(
    pin.interrupted ||
      ciInterrupted ||
      pkgInterrupted ||
      reviews.some((r) => r.advice === 'UNAVAILABLE'),
  );
  const advice = reviews.map((r) => r.advice).join(' / ');
  if (mode !== 'packages' || !reasons.length) await confirmRevision(settings, build, reasons);
  if (pin.fingerprint && inspect(settings.root).fingerprint !== pin.fingerprint)
    reasons.push('input changed');
  const decision = reasons.length ? 'REVIEW' : 'KEEP';
  const confirmations = [];
  if (build.ciReconciled) confirmations.push('Sonar app confirms analysis');
  if (pkgReview?.reconciled) confirmations.push('four pins match registry and lockfile');
  return {
    ...build,
    ...registry,
    incomplete,
    releaseReconciled: pkgReview?.reconciled,
    pin: pin.pin,
    advice,
    decision,
    reason: reasons.join(', ') || confirmations.join(', ') || 'checks clear',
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
      pending = undefined;
      pending = await observe(settings);
      return !pending.incomplete;
    },
    log(event, details) {
      if (event === 'sweep-end') {
        const data = pending ?? { decision: 'REVIEW', reason: 'check interrupted' };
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
