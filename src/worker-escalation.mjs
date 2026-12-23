import assert from 'node:assert/strict';
import { digest } from './repair.mjs';
import { waitLines,exerciseWorkers,materializeWorkers,workerCount,auditWorkerReceipt } from './worker-status-repair.mjs';

export const heldWorkerRun=51379342081;
export const heldWorkerDir='runs/2026-12-23-worker-status-51379342081';
const heldHash='dc5f4d68271ef03546beff46db5acd1b5b59abb53f80dfbba5b26ea9a09e6297';
export function auditWorkerHold(rows,source) {
  assert.deepEqual(rows.map(r=>r.stage),['before','writer','after','decision']);
  assert.ok(rows.every((r,i)=>Number.isFinite(Date.parse(r.time))&&(i===0||r.time>=rows[i-1].time)));
  const [before,writer,after,decision]=rows;
  assert.deepEqual(before.rows,exerciseWorkers(source,null));
  assert.equal(workerCount(before.rows),2);
  assert.equal(writer.index,0);
  assert.equal(after.hash,heldHash);
  assert.equal(digest(materializeWorkers(source,waitLines[0])),heldHash);
  // Scheduling may change how many other children finish before a fail-fast
  // parent's EXIT trap. The archived counts stay literal; validate statuses
  // against real independent execution and validate observed count bounds.
  const observed=exerciseWorkers(source,waitLines[0]);
  assert.equal(after.rows.length,observed.length);
  for(let i=0;i<observed.length;i++) {
    const historic=after.rows[i],current=observed[i];
    assert.deepEqual([historic.workers,historic.expected,historic.observed,historic.pass],
      [current.workers,current.expected,current.observed,current.pass]);
    assert.ok(Number.isInteger(historic.completed)&&historic.completed>0&&historic.completed<=historic.workers.length);
    assert.equal(historic.pass,historic.observed===historic.expected&&historic.completed===historic.workers.length);
  }
  assert.equal(workerCount(after.rows),2);
  const failure=after.rows[1];
  assert.deepEqual([failure.workers,failure.observed,failure.completed],[[7,0,0],7,1]);
  assert.equal(decision.verdict,'HOLD');
  assert.equal(decision.reason,'REGRESSION');
  return {run:heldWorkerRun,hash:heldHash,before:2,after:2, failure:{workers:failure.workers,status:failure.observed,completed:failure.completed}};
}
export function feedbackWriter(model,held) {
  const feedback=' The previous candidate '+waitLines[0]+' failed the real three-worker test: child exit statuses '+held.failure.workers.join(',')+
    ', parent exit '+held.failure.status+', only '+held.failure.completed+' of 3 children complete when the parent exits. Preserve this regression; repair it so every PID is awaited and final status is 1 on any failure.';
  return {...model,async generate(args) {
    const i=args.messages.findLastIndex(msg=>msg.role==='user');
    assert.ok(i>=0&&typeof args.messages[i].content==='string');
    const messages=args.messages.map((msg,index)=>index===i?{...msg,content:msg.content+feedback}:msg);
    return model.generate({...args,messages});
  }};
}
export function auditEscalation(rows,heldRows,source) {
  const held=auditWorkerHold(heldRows,source);
  assert.equal(rows[0].stage,'prior');
  assert.equal(rows[0].run,held.run);
  assert.equal(rows[0].hash,held.hash);
  assert.deepEqual(rows[0].failure,held.failure);
  assert.ok(Number.isFinite(Date.parse(rows[0].time))&&rows[0].time<=rows[1].time);
  return auditWorkerReceipt(rows.slice(1),source);
}
