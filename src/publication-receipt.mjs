import assert from 'node:assert/strict';
import { digest } from './repair.mjs';

const mutations=['branch','tree','commit','advance','draft'];
const stops=['branch','advance','draft'];

function verifyRuns(runs, passed) {
  assert.equal(runs.length,stops.length);
  for (const [index,row] of runs.entries()) {
    const stop=stops[index];
    const prior=mutations.slice(0,mutations.indexOf(stop)+1);
    assert.equal(row.stopAt,stop);
    assert.equal(row.killed,true);
    assert.deepEqual(row.before,prior);
    assert.deepEqual(row.after,passed?mutations:prior);
    assert.equal(row.exit,passed?0:2);
    assert.equal(row.prCount,passed||stop==='draft'?1:0);
    assert.equal(row.pass,passed);
  }
}

// Only an ordered live receipt with an independently reconstructed candidate
// and no duplicated completed mutations can authorize the connector draft plan.
// This proves the local simulated transport scenarios, not actual GitHub writes.
export function auditPublicationReceipt(events,candidate,proposal,expectedPriorHash) {
  const stages=['before'];
  if(expectedPriorHash!==undefined)stages.push('feedback');
  stages.push('writer','after','review','memory','decision');
  assert.deepEqual(events.map(row=>row.stage),stages);
  let prior=-Infinity;
  for (const event of events) {
    const t=Date.parse(event.time);
    assert.ok(Number.isFinite(t)&&t>=prior,'Invalid timestamp sequence');
    prior=t;
  }
  if(expectedPriorHash!==undefined) {
    const feedback=events[1];
    assert.equal(feedback.priorHash,expectedPriorHash);
    assert.equal(feedback.priorWriter,2);
    assert.equal(feedback.attempt,2);
  }
  const [before,writer,after,review,memory,decision]=events.filter(r=>r.stage!=='feedback');
  verifyRuns(before.runs,false);
  verifyRuns(after.runs,true);
  assert.ok(Number.isInteger(proposal)&&proposal>=0&&proposal<2,'Unapproved proposal');
  assert.equal(writer.index,proposal);
  assert.equal(decision.proposal,proposal);
  assert.equal(after.hash,digest(candidate));
  assert.equal(decision.hash,after.hash);
  assert.equal(review.advice,'KEEP');
  assert.equal(memory.recalled,true);
  assert.equal(decision.recalled,true);
  assert.equal(decision.verdict,'DRAFT');
  assert.equal(decision.publicationAuthorized,false);
  return {before:0,after:3,killed:3,duplicateCompletedMutations:0,modelReview:'KEEP',
    memoryRecalled:true,candidateSha256:after.hash,
    durationMs:Date.parse(decision.time)-Date.parse(before.time),actualGitHubMutations:0,
    disposition:'DRAFT_CANDIDATE'};
}
