import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { comparePins, isPin } from './policy.mjs';
import { isRevision } from './sonar.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

// Encode the expected coverage independently of the archive manifest, which
// otherwise could be truncated together with an omitted file. No paths from
// the manifest are dereferenced.
export function verifyManifest(read, folder, files) {
  const expected = files.map(file => hash(read(folder + '/' + file)) + '  ' + file);
  assert.equal(read(folder + '/SHA256SUMS').toString(), expected.join('\n') + '\n', folder);
  return files.length;
}

export function auditPilot(text, guardsExpected = false) {
  const rows = text.trim().split('\n').map(JSON.parse);
  const events = guardsExpected ? ['format-receipt', 'guard-receipt', 'portfolio-receipt'] :
    ['format-receipt', 'portfolio-receipt'];
  assert.deepEqual(rows.map(row => row.data.event), events);
  let prior = -Infinity;
  let priorElapsed = -1;
  for (const row of rows) {
    const time = Date.parse(row.loggedAt);
    assert.ok(Number.isFinite(time) && time >= prior, 'receipt timestamps');
    prior = time;
    if (guardsExpected || row.data.elapsedMs !== undefined) {
      assert.ok(Number.isSafeInteger(row.data.elapsedMs) && row.data.elapsedMs >= 0 &&
        row.data.elapsedMs >= priorElapsed, 'pilot elapsed time');
      priorElapsed = row.data.elapsedMs;
    }
  }
  const format = rows[0].data.result;
  assert.ok(['REVIEW', 'PROPOSE'].includes(format.verdict) &&
    ['.nvmrc','.node-version'].includes(format.file) && isPin(format.current) && isPin(format.minimum) &&
    typeof format.fingerprint === 'string' && /^[0-9a-f]{64}$/.test(format.fingerprint));
  if (format.verdict === 'PROPOSE') {
    const header='--- a/'+format.file+'\n+++ b/'+format.file+'\n@@ -1 +1 @@\n';
    const endings=['\r\n','\n\\ No newline at end of file\n'];
    assert.ok(endings.some(ending=>format.patch===header+'-'+format.current+ending+'+'+format.current+'\n'),
      'format patch must preserve the numeric version');
    assert.ok(format.advice === 'KEEP' && format.verified === true &&
      comparePins(format.current, format.minimum) >= 0 &&
      typeof format.patch === 'string' && hash(format.patch) === format.patchHash, 'format proof');
  } else assert.equal(format.patch, undefined, 'held format must not include a patch');
  const guard = guardsExpected ? rows[1].data.result : undefined;
  if (guardsExpected) {
    assert.equal(Object.keys(guard).length, 3);
    assert.ok(['ambiguousBlocked','belowMinimum','unchanged'].every(key => Object.hasOwn(guard,key)));
    assert.ok(Object.values(guard).every(v => typeof v === 'boolean'));
  }
  const portfolio = rows.at(-1).data.result;
  assert.equal(portfolio.schema, 'nightguard-portfolio-v1');
  assert.deepEqual(portfolio.rows.map(row => row.repo), ['upendra512/NightGuard','nodejs/node']);
  assert.equal(portfolio.reviewed, 2);
  for (const row of portfolio.rows) {
    assert.ok(Array.isArray(row.reasons) && ['KEEP','REVIEW'].includes(row.decision));
    if (row.decision === 'KEEP') {
      assert.ok(row.stable === true && row.ci === 'success' &&
        Number.isSafeInteger(row.ciRun) && row.ciRun > 0 && row.gate === 'PASS' &&
        isRevision(row.sha) && row.analysis?.status === 'PASS' &&
        row.analysis.analyzed === row.sha && typeof row.analysis.analysisId === 'string' &&
        /^[a-zA-Z0-9_-]{1,180}$/.test(row.analysis.analysisId) &&
        row.app === true && ['KEEP','REVIEW'].includes(row.advice) && row.reasons.length === 0,
      'KEEP requires exact independent CI, Sonar and stable head');
    } else assert.ok(row.reasons.length > 0, 'held portfolio row without reason');
  }
  assert.equal(portfolio.kept, portfolio.rows.filter(row => row.decision === 'KEEP').length);
  // This fixture intentionally has no Sonar project for the second repository.
  assert.equal(portfolio.rows[1].decision, 'REVIEW');
  return {format: format.verdict, kept: portfolio.kept, guards: guard,
    passed: format.verdict === 'PROPOSE' && (!guard || Object.values(guard).every(Boolean)) &&
      portfolio.rows[0].decision === 'KEEP' && portfolio.rows[1].stable === true};
}
