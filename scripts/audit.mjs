// Verify the archived shift in place. No network calls or writes.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { audit } from '../src/evidence.mjs';
import { auditPilot, verifyManifest } from '../src/receipt-audit.mjs';
import { auditArenaReceipt } from '../src/arena-receipt.mjs';
import { auditIncidentJournal } from '../src/incident.mjs';
import { pilotTargets } from './incident.mjs';
import { auditReleaseProof } from '../src/release-proof.mjs';
import { auditContext } from './sonar-context-pilot.mjs';
import { materialize,proposals,FIRST_ATTEMPT_HASH,verifiedFeedback } from './draft-publication-pilot.mjs';
import { auditHeldPublication,auditOperatorRecovery } from '../src/publication-receipt.mjs';
import { heldDir,recoverHeldCandidate,auditHeldReReview } from '../src/tx-type-rereview.mjs';
import { heldWorkerDir,auditWorkerHold } from '../src/worker-escalation.mjs';

const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root));
const checks = read('docs/evidence.sha256').toString().trim().split('\n');
assert.equal(checks.length, 8);
for (const entry of checks) {
  const [hash, file] = entry.split('  ');
  assert.equal(createHash('sha256').update(read(file)).digest('hex'), hash, file);
}
const folder = 'runs/2026-12-18/';
const rows = read(folder + 'events.jsonl')
  .toString()
  .trim()
  .split('\n')
  .map(JSON.parse);
const revision = '48c2434db6eb873e772ffcafb33ebf11b2d9205d';
const { observations, ...timing } = audit(
  Object.groupBy(rows, (r) => r.mode),
  revision,
);
assert.deepEqual(timing, JSON.parse(read(folder + 'timing.json')));
assert.equal(timing.complete, true);
assert.equal(observations.length, 52);
assert.ok(observations.every((r) => r.ok && r.sha === revision && r.decision === 'REVIEW'));
const missing = observations.filter((r) => r.gate === 'MISSING').length;
const scans = observations.filter((r) => r.packages);
assert.equal(missing, 45);
assert.equal(scans.length, 41);
assert.ok(
  scans.every(
    (r) =>
      r.packages.length === 4 &&
      r.packages.every((p) => p.current === p.latest && p.change === 'current'),
  ),
);
// Audit the second shift independently. A final KEEP must retain the raw dissent.
const second = 'runs/2026-12-19-50315216246/';
const files = ['README.md', 'events.jsonl', 'morning.md', 'timing.json', 'sources.json'];
const manifest = files.map((file) => {
  const digest = createHash('sha256').update(read(second + file)).digest('hex');
  return digest + '  ' + file;
});
assert.equal(read(second + 'SHA256SUMS').toString(), manifest.join('\n') + '\n');
const events = read(second + 'events.jsonl').toString().trim().split('\n').map(JSON.parse);
const watched = 'ebc220627003992d89dbb86e719845c3f341e5fd';
const { observations: results, ...windowStats } = audit(
  Object.groupBy(events, (event) => event.mode),
  watched,
);
assert.deepEqual(windowStats, JSON.parse(read(second + 'timing.json')));
assert.equal(windowStats.complete, true);
assert.equal(events.length, 162);
assert.equal(results.length, 52);
for (const row of results) {
  assert.ok(row.ok && !row.incomplete && row.sha === watched && row.decision === 'KEEP');
  if (row.mode === 'full') assert.equal(row.pin, 'SKIP');
}
const builds = results.filter((row) => row.mode !== 'packages');
assert.equal(builds.length, 45);
for (const row of builds) {
  assert.equal(row.advice.split(' / ')[0], 'REVIEW');
  assert.equal(row.ciReconciled, true);
  assert.equal(row.changed, false);
  assert.equal(row.ci, 'success');
  assert.equal(row.gate, 'PASS');
  assert.equal(row.analyzed, watched);
  assert.equal(row.analysisId, 'cd05621c-fc73-48c3-96d6-b1ce316b650c');
}
const releases = results.filter((row) => row.mode !== 'ci');
assert.equal(releases.length, 41);
for (const row of releases) {
  assert.equal(row.advice.split(' / ').at(-1), 'KEEP');
  assert.ok(!row.releaseReconciled);
  assert.equal(row.updates, 0);
  assert.equal(row.packages.length, 4);
  assert.ok(row.packages.every((p) => p.current === p.latest && p.change === 'current'));
}
const secondShift = {
  filesVerified: files.length,
  events: events.length,
  observations: results.length,
  reconciledBuilds: builds.length,
  allCurrentScans: releases.length,
  ...windowStats,
};
const additionalArchives = {
  '2026-12-23-worker-status-51379342081': ['README.md','events.jsonl','github-log-events.txt','source.json'],
  '2026-12-23-tx-type-rereview-51377125219': ['README.md','events.jsonl','github-log-events.txt','source.json'],
  '2026-12-23-tx-type-pr14-initial-quality': ['README.md','check.json','issues.json'],
  '2026-12-23-tx-type-repair-51375575204': ['README.md','events.jsonl','github-log-events.txt','source.json'],
  'pr13-postmerge-2026-12-23': ['README.md','automatic-smoke.jsonl','fresh-smoke.jsonl','fresh-smoke-source.json','merge-and-checks.json','ng13-main-gate.json','ng13-qualify.json','ng13-wrong-sha.json','protected-blobs.json'],
  'draft-publication-2026-12-23-first': ['README.md','events.jsonl'],
  'draft-publication-2026-12-23-retry': ['README.md','events.jsonl'],
  'draft-publication-2026-12-23-operator': ['README.md','probe.json','candidate.mjs.txt'],
  'sonar-context-2026-12-23-panel': ['README.md','events.jsonl','sources.json'],
  'sonar-context-2026-12-23-operator': ['README.md','matrix.json','judge-proof.json','local-tests.txt','sonar-failure.json'],
  'sonar-context-2026-12-23-first': ['README.md','events.jsonl','sources.json'],
  'release-attempt-2026-12-23': ['README.md','initial-hold.json','corrected-ready.json','sources.json','gate.json','smoke-events.jsonl','smoke-source.json'],
  'release-proof-2026-12-23': ['README.md','receipts.json','local.json','sources.json'],
  'incident-triage-2026-12-23': ['README.md','events.jsonl','sources.json','quality-failure.json'],
  'final-main-smoke-2026-12-23': ['README.md','events.jsonl','sources.json'],
  'receipt-integrity-2026-12-23': ['README.md','probe.json','targeted-tests.txt'],
  'repair-arena-2026-12-23-live': ['README.md','events.jsonl','sources.json'],
  'repair-arena-2026-12-23-local': ['README.md','matrix.json','execution.json'],
  'real-repair-2026-12-22': ['README.md','attempt1.jsonl','sonar-first.json'],
  'real-repair-2026-12-22-followup': ['README.md','attempt2.jsonl'],
  'real-repair-2026-12-22-third': ['README.md','attempt3.jsonl','sonar-green.json'],
  'real-repair-2026-12-22-fourth': ['README.md','attempt4.jsonl','sonar-green.json'],
  'real-repair-2026-12-23-fifth': ['README.md','attempt5.jsonl','sonar-green.json'],
  'checkpoint-repair-2026-12-23-first': ['README.md','events.jsonl','sonar.json'],
  'checkpoint-repair-2026-12-23-second': ['README.md','events.jsonl','sonar.json'],
  'checkpoint-repair-2026-12-23-operator': ['README.md','probe.json'],
  'final-day-2026-12-23': ['README.md','main-gate.json'],
  'benchmark-2026-12-21': ['README.md','controlled.json'],
  'repair-2026-12-21': ['README.md','draft.jsonl','sources.json','candidate.jsonl'],
  'smoke-2026-12-20-50604695311': ['README.md','events.jsonl'],
  'smoke-2026-12-20-50605684409': ['events.jsonl','morning.md','README.md'],
  'smoke-2026-12-20-50630121438': ['README.md','events.jsonl','morning.md'],
  'smoke-2026-12-21-50869531626': ['README.md','events.jsonl','morning.md','sources.json'],
  'competitive-2026-12-22': ['README.md','attempt1.jsonl','attempt2.jsonl','local-test-summary.txt','public-api.json','sonar-pr.json'],
  'competitive-followup-2026-12-22': ['README.md','attempt3.jsonl'],
  'competitive-sonar-2026-12-22': ['README.md','gate-failure.json'],
};
const archiveFilesVerified = Object.entries(additionalArchives).reduce((count,[dir,files]) =>
  count + verifyManifest(read,'runs/'+dir,files),0);
const readRows = path => read(path).toString().trim().split('\n').map(JSON.parse);
const txSource=read('test/fixtures/tx-type-original.sh.txt').toString();
const heldTxRows=readRows(heldDir+'/events.jsonl');
const heldTxCandidate=recoverHeldCandidate(heldTxRows,txSource);
const txRepairProof={initial:'HOLD',before:3,after:8,candidateHash:heldTxCandidate.hash,
  firstReview:[heldTxRows[3].candidate,heldTxRows[3].baseline],published:false,
  second:auditHeldReReview(readRows('runs/2026-12-23-tx-type-rereview-51377125219/events.jsonl'),heldTxRows,txSource)};
const workerHeldProof=auditWorkerHold(readRows(heldWorkerDir+'/events.jsonl'),txSource);
const postmergeFolder='runs/pr13-postmerge-2026-12-23/';
const postmergeSha='98ba219b9d66ca34a98be7fc781ee696ccbca1d3';
const postmergeMetadata=JSON.parse(read(postmergeFolder+'merge-and-checks.json'));
assert.equal(postmergeMetadata.merge.sha,postmergeSha);
assert.equal(postmergeMetadata.merge.changed,0);
assert.equal(postmergeMetadata.merge.preservedHistoricalBlobs,136);
assert.equal(JSON.parse(read(postmergeFolder+'protected-blobs.json')).length,136);
const positive=JSON.parse(read(postmergeFolder+'ng13-qualify.json')).receipt;
const negative=JSON.parse(read(postmergeFolder+'ng13-wrong-sha.json')).receipt;
assert.deepEqual(auditReleaseProof(positive),{ready:true,sha:postmergeSha});
assert.deepEqual(auditReleaseProof(negative),{ready:false,sha:null});
const automaticSmoke=readRows(postmergeFolder+'automatic-smoke.jsonl');
const postCiSmoke=readRows(postmergeFolder+'fresh-smoke.jsonl');
function auditPostmergeSmoke(journal,expected) {
  assert.deepEqual(journal.map(r=>r.event),['start','sweep-start','observation','sweep-end','sweep-start','observation','sweep-end','finish']);
  assert.ok(journal.every((r,i)=>Number.isFinite(Date.parse(r.time))&&(i===0||r.time>=journal[i-1].time)&&r.revision===postmergeSha));
  const observed=journal.filter(r=>r.event==='observation');
  assert.deepEqual(observed.map(r=>[r.decision,r.ci,r.gate]),[expected,expected]);
  assert.ok(observed.every(r=>r.ok&&r.sha===postmergeSha&&!r.changed&&!r.incomplete&&r.updates===0&&
    r.packages.length===4&&r.packages.every(p=>p.current===p.latest&&p.change==='current')));
  assert.equal(journal.at(-1).attempts,2);
  assert.equal(journal.at(-1).successes,2);
  return observed;
}
auditPostmergeSmoke(automaticSmoke,['REVIEW','pending','STALE']);
const freshRows=auditPostmergeSmoke(postCiSmoke,['KEEP','success','PASS']);
assert.ok(freshRows.every(r=>r.analysisId===positive.first.analysis.id&&r.analyzed===postmergeSha&&r.ciReconciled));
const postmergeProof={sha:postmergeSha,ready:true,wrongSha:'HOLD',automatic:['REVIEW','REVIEW'],fresh:['KEEP','KEEP']};
const publicationBaseline=read('test/fixtures/draft-publication-baseline.txt').toString();
const invalidPublication=materialize(publicationBaseline,proposals[2]);
const firstPublication=read('runs/draft-publication-2026-12-23-first/events.jsonl').toString();
verifiedFeedback(firstPublication);
const publicationRows=text=>text.trim().split('\n').map(JSON.parse);
const publicationFirst=auditHeldPublication(publicationRows(firstPublication),invalidPublication);
const publicationRetry=auditHeldPublication(publicationRows(read('runs/draft-publication-2026-12-23-retry/events.jsonl').toString()),invalidPublication,FIRST_ATTEMPT_HASH);
const publicationOperator=auditOperatorRecovery(JSON.parse(read('runs/draft-publication-2026-12-23-operator/probe.json')));
assert.equal(read('runs/draft-publication-2026-12-23-operator/candidate.mjs.txt').toString(),materialize(publicationBaseline,proposals[0]));
const draftPublication={first:publicationFirst,retry:publicationRetry,operator:publicationOperator};
const contextFolder='runs/sonar-context-2026-12-23-first/';
const contextRows=read(contextFolder+'events.jsonl').toString().trim().split('\n').map(JSON.parse);
const contextSource=JSON.parse(read(contextFolder+'sources.json'));
const contextAudit=await auditContext();
assert.deepEqual(contextRows.map(r=>r.stage),['baseline','variants','triage','decision']);
assert.equal(contextRows[0].hash,contextAudit.baselineHash);
assert.equal(contextRows[0].passed,contextAudit.before.passed);
assert.equal(contextRows[0].falseClears,contextAudit.before.falseClears);
assert.deepEqual(contextRows[1].variants,contextAudit.variants);
assert.equal(contextRows[2].advice,'REVIEW');
assert.equal(contextRows[3].verdict,'HOLD');
assert.equal(contextRows[3].reason,'TRIAGE_NOT_APPROVED');
assert.equal(contextSource.conclusion,'failure');
assert.equal(contextSource.exitCode,2);
assert.ok(contextRows.every((r,i)=>Number.isFinite(Date.parse(r.time))&&(i===0||r.time>=contextRows[i-1].time)));
const contextOperator='runs/sonar-context-2026-12-23-operator/';
assert.deepEqual(JSON.parse(read(contextOperator+'matrix.json')),contextAudit);
const contextProof=JSON.parse(read(contextOperator+'judge-proof.json'));
assert.equal(contextProof.passed,true);
assert.deepEqual(contextProof.identity,{before:32,after:54,total:54,falseClearsBefore:22,falseClearsAfter:0,incompleteVariantsRejected:6});
assert.equal(contextProof.recovery.killed,true);
assert.equal(contextProof.priorRelease.wrongSha,'HOLD');
const contextFailure=JSON.parse(read(contextOperator+'sonar-failure.json'));
assert.equal(contextFailure.gate,'ERROR');
assert.equal(contextFailure.officialCheck.head_sha,contextFailure.headSha);
assert.equal(contextFailure.officialCheck.conclusion,'failure');
assert.equal(contextFailure.conditions.new_duplicated_lines_density.status,'ERROR');
assert.ok(Number(contextFailure.conditions.new_duplicated_lines_density.actual)>Number(contextFailure.conditions.new_duplicated_lines_density.limit));
assert.equal(contextFailure.ignoredConditions,false);
const contextPanelDir='runs/sonar-context-2026-12-23-panel/';
const contextPanelRows=read(contextPanelDir+'events.jsonl').toString().trim().split('\n').map(JSON.parse);
const contextPanelSource=JSON.parse(read(contextPanelDir+'sources.json'));
assert.deepEqual(contextPanelRows.map(r=>r.stage),['source','writer','challenge','challenge','challenge','memory','decision']);
assert.ok(contextPanelRows.every((r,i)=>Number.isFinite(Date.parse(r.time))&&(i===0||r.time>=contextPanelRows[i-1].time)));
assert.equal(contextPanelRows[0].hash,contextAudit.variants[6].hash);
assert.equal(contextPanelRows[0].before,contextAudit.before.passed);
assert.equal(contextPanelRows[0].after,contextAudit.variants[6].passed);
assert.equal(contextPanelRows[1].selected,3);
assert.equal(contextPanelRows[1].matched,false);
const challenges=contextPanelRows.slice(2,5);
assert.deepEqual(challenges.map(r=>r.index),[2,6,5]);
assert.deepEqual(challenges.map(r=>r.expected),challenges.map(r=>contextAudit.variants[r.index].falseClears?'REVIEW':'KEEP'));
assert.deepEqual(challenges.map(r=>r.advice),['REVIEW','REVIEW','REVIEW']);
const contextPanel={verdict:'HOLD',writerMatched:false,matched:2,total:3,recalled:true,publicationAuthorized:false};
const {stage:panelStage,time:panelTime,sourceHash:panelHash,...panelDecision}=contextPanelRows.at(-1);
assert.equal(panelStage,'decision');
assert.ok(Number.isFinite(Date.parse(panelTime)));
assert.equal(panelHash,contextAudit.variants[6].hash);
assert.deepEqual(panelDecision,contextPanel);
assert.equal(contextPanelRows[5].recalled,true);
assert.equal(contextPanelSource.conclusion,'failure');
assert.equal(contextPanelSource.exitCode,2);
const contextPilot={verdict:'HOLD',triage:'REVIEW',falseClearsBefore:contextAudit.before.falseClears,
  variants:contextAudit.variants.length,run:contextSource.run};
const releaseFolder='runs/release-proof-2026-12-23/';
const hostedRelease=JSON.parse(read(releaseFolder+'receipts.json'));
const localRelease=JSON.parse(read(releaseFolder+'local.json'));
const releaseSources=JSON.parse(read(releaseFolder+'sources.json'));
assert.equal(hostedRelease.run,releaseSources.run);
assert.ok(Number.isSafeInteger(hostedRelease.run)&&hostedRelease.run>0);
for (const archive of [hostedRelease,localRelease]) {
  assert.deepEqual(auditReleaseProof(archive.positive.receipt),{ready:true,sha:releaseSources.observedSha});
  assert.deepEqual(auditReleaseProof(archive.negative.receipt),{ready:false,sha:null});
  assert.equal(archive.negative.receipt.first.blocker,'EXPECTED_SHA');
  assert.equal(archive.negative.receipt.second.blocker,'EXPECTED_SHA');
  assert.equal(archive.negative.receipt.first.sha,releaseSources.observedSha);
}
assert.deepEqual(hostedRelease.positive.receipt.first,localRelease.positive.receipt.first);
assert.equal(hostedRelease.positive.recalled,true);
const releaseProof={ready:true,wrongSha:'HOLD',advice:hostedRelease.positive.receipt.advice,recalled:hostedRelease.positive.recalled,
  sha:releaseSources.observedSha,independentlyMatched:true};
const attemptFolder='runs/release-attempt-2026-12-23/';
const initialAttempt=JSON.parse(read(attemptFolder+'initial-hold.json')).receipt;
const correctedAttempt=JSON.parse(read(attemptFolder+'corrected-ready.json')).receipt;
const attemptSources=JSON.parse(read(attemptFolder+'sources.json'));
const attemptGate=JSON.parse(read(attemptFolder+'gate.json'));
const attemptSmoke=JSON.parse(read(attemptFolder+'smoke-source.json'));
const attemptObservations=read(attemptFolder+'smoke-events.jsonl').toString().trim().split('\n').map(JSON.parse);
assert.deepEqual(auditReleaseProof(initialAttempt),{ready:false,sha:null});
assert.equal(initialAttempt.first.blocker,'CI_ATTEMPT');
assert.equal(initialAttempt.second.blocker,'CI_ATTEMPT');
assert.deepEqual(auditReleaseProof(correctedAttempt),{ready:true,sha:initialAttempt.expected});
assert.equal(correctedAttempt.first.run.updatedAt,attemptSources.listing.observed.updated_at);
assert.equal(correctedAttempt.first.run.attemptUpdatedAt,attemptSources.attempt.observed.updated_at);
assert.equal(correctedAttempt.first.run.id,attemptSources.attempt.observed.id);
assert.equal(correctedAttempt.first.run.attempt,attemptSources.attempt.observed.run_attempt);
assert.equal(attemptGate.ready,true);
assert.equal(attemptGate.sha,initialAttempt.expected);
assert.equal(attemptGate.gate.analysisId,correctedAttempt.first.analysis.id);
assert.equal(attemptSmoke.headSha,initialAttempt.expected);
assert.equal(attemptObservations.length,attemptSmoke.events);
assert.ok(attemptObservations.every(r=>r.revision===attemptSmoke.headSha));
const attemptDecisions=attemptObservations.filter(r=>r.event==='observation');
assert.deepEqual(attemptDecisions.map(r=>[r.ok,r.decision,r.ci,r.gate]),[[true,'REVIEW','pending','STALE'],[true,'REVIEW','pending','STALE']]);
assert.equal(attemptObservations.at(-1).attempts,2);
assert.equal(attemptObservations.at(-1).successes,2);
const releaseAttempt={initial:'HOLD',corrected:'READY',sha:initialAttempt.expected,observations:2};
const incidentFolder = 'runs/incident-triage-2026-12-23/';
const incidentRows = read(incidentFolder+'events.jsonl').toString().trim().split('\n').map(JSON.parse);
const incidentSources = JSON.parse(read(incidentFolder+'sources.json'));
const incidentTriage = auditIncidentJournal(incidentRows,pilotTargets);
assert.deepEqual(incidentTriage,incidentSources.summary);
assert.deepEqual(incidentTriage,{stable:3,matched:1,reviewed:2,total:3,recalled:true});
assert.deepEqual(incidentRows.slice(0,-1).map(r=>r.result.evidence),incidentSources.corroboration.receipts);
assert.equal(incidentSources.corroboration.matched,3);
assert.equal(incidentSources.conclusion,'failure');
assert.equal(incidentSources.exitCode,2);
assert.deepEqual(incidentRows.slice(0,-1).map(r=>r.result.decision),['REVIEW','REVIEW','OBSERVED_SUCCESS']);
const baselineSmoke = read('runs/final-main-smoke-2026-12-23/events.jsonl').toString().trim().split('\n').map(JSON.parse);
const baselineSources = JSON.parse(read('runs/final-main-smoke-2026-12-23/sources.json'));
assert.deepEqual(baselineSmoke.map(row=>row.event), ['start','sweep-start','observation','sweep-end','sweep-start','observation','sweep-end','finish']);
assert.ok(baselineSmoke.every((row,i)=>row.revision === baselineSources.headSha &&
  Number.isFinite(Date.parse(row.time)) && (i === 0 || row.time >= baselineSmoke[i-1].time)));
assert.equal(baselineSmoke.at(-1).attempts,2);
assert.equal(baselineSmoke.at(-1).successes,2);
const baselineRows = baselineSmoke.filter(row => row.event === 'observation');
assert.equal(baselineRows.length, 2);
assert.deepEqual(baselineRows.map(r => r.decision), ['REVIEW', 'KEEP']);
assert.ok(baselineRows.every(r => r.sha === baselineSources.headSha && r.ok && !r.changed && r.updates === 0));
assert.deepEqual([baselineRows[0].ci, baselineRows[0].gate], ['pending', 'STALE']);
assert.deepEqual([baselineRows[1].ci, baselineRows[1].gate], ['success', 'PASS']);
assert.equal(baselineRows[1].analyzed, baselineSources.headSha);
assert.equal(baselineRows[1].analysisId, baselineSources.analysisId);
assert.equal(baselineRows[1].ciReconciled, true);
const hardenedRecovery = JSON.parse(read('runs/receipt-integrity-2026-12-23/probe.json'));
assert.deepEqual(hardenedRecovery, {killed:true,receipts:true,firstChecks:2,totalChecks:2,modelCalls:3,resumed:true,memory:true});
const localArena = JSON.parse(read('runs/repair-arena-2026-12-23-local/matrix.json'));
const liveArena = auditArenaReceipt(read('runs/repair-arena-2026-12-23-live/events.jsonl').toString().trim().split('\n').map(JSON.parse), localArena);
assert.deepEqual(liveArena,{complete:true,verdict:'HOLD',matched:2,total:3,recalled:true});
const attempts = ['attempt1.jsonl','attempt2.jsonl'].map(file =>
  auditPilot(read('runs/competitive-2026-12-22/'+file).toString()));
attempts.push(auditPilot(read('runs/competitive-followup-2026-12-22/attempt3.jsonl').toString(),true));
assert.deepEqual(attempts.map(a=>a.passed),[false,false,true]);

console.log(
  JSON.stringify(
    {
      filesVerified: checks.length,
      events: rows.length,
      observations: observations.length,
      missingGates: missing,
      allCurrentScans: scans.length,
      ...timing,
      secondShift,
      archiveFilesVerified,
      draftPublication,
      postmergeProof,
      txRepairProof,
      workerHeldProof,
      contextPilot,
      contextPanel,
      baselineSmoke: {observations:baselineRows.length, decisions:baselineRows.map(row=>row.decision), sha:baselineSources.headSha},
      hardenedRecovery,
      liveArena,
      incidentTriage,
      releaseProof,
      releaseAttempt,
      competitivePilots: attempts,
    },
    null,
    2,
  ),
);
