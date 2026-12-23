import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TARGET } from './tx-type-repair.mjs';
import { digest } from './repair.mjs';

const old='for proc in $( seq 0 $(( CORES - 1 )) ); do _tx_types $proc > 2019-07-tx-types.$proc & done\nwait';
export const waitLines=Object.freeze(['wait "$pid"','wait "$pid" || status=0','wait "$pid" || status=1','wait "$pid" || :']);
const cases=Object.freeze([[0,0,0],[7,0,0],[0,5,0],[0,0,9],[3,4,5],[7],[0]]);
export const reviewerAnswers=Object.freeze(Array.from({length:8},(_,i)=>[i>>2&1,i>>1&1,i&1].join(' ')));
function replacement(line) {
  if(line===null)return old;
  assert.ok(waitLines.includes(line),'Unapproved wait line');
  return 'pids=()\nfor proc in $( seq 0 $(( CORES - 1 )) ); do\n  _tx_types "$proc" > "2019-07-tx-types.$proc" &\n  pids+=("$!")\ndone\nstatus=0\nfor pid in "${pids[@]}"; do\n  '+line+'\ndone\nexit "$status"';
}
export function materializeWorkers(source,line) {
  assert.equal(digest(source),TARGET.sourceHash);
  assert.equal(source.split(old).length,2);
  return source.replace(old,replacement(line));
}
function runWorkers(source,line,statuses) {
  materializeWorkers(source,line);
  const dir=mkdtempSync(join(tmpdir(),'nightguard-worker-test-'));
  try {
    const delays=statuses.map((_,i)=>i===0?'0.01':i===1?'0.16':'0.08').join(' ');
    const prefix='set -eu\nCORES='+statuses.length+'\nstatuses=('+statuses.join(' ')+')\ndelays=('+delays+')\n'+
      '_tx_types() { sleep "${delays[$1]}"; printf x > "completed.$1"; return "${statuses[$1]}"; }\n'+
      'trap \'done_count=0; for f in completed.*; do if [[ -e "$f" ]]; then done_count=$((done_count+1)); fi; done; printf "%s" "$done_count" > parent-count\' EXIT\n';
    const p=spawnSync('/bin/bash',['-c',prefix+replacement(line)],{cwd:dir,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'},encoding:'utf8',timeout:5000,maxBuffer:4096});
    assert.equal(p.signal,null);
    assert.equal(p.error,undefined);
    assert.equal(p.stderr,'');
    const completed=Number(readFileSync(join(dir,'parent-count'),'utf8'));
    const expected=statuses.some(n=>n!==0)?1:0;
    assert.ok(Number.isInteger(p.status)&&Number.isInteger(completed));
    return {workers:statuses,expected,observed:p.status,completed,pass:p.status===expected&&completed===statuses.length};
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
}
export function exerciseWorkers(source,line) {
  const candidate=materializeWorkers(source,line);
  const syntax=spawnSync('/bin/bash',['-n'],{input:candidate,encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
  assert.equal(syntax.status,0);
  return cases.map(statuses=>runWorkers(source,line,statuses));
}
export function workerCount(rows){return rows.filter(r=>r.pass).length}
export function workerChallenge(source,line) {
  const mixed=runWorkers(source,line,[4,0,2]);
  const success=runWorkers(source,line,[0,0]);
  const baseline=runWorkers(source,null,[4,0,2]);
  return [mixed.observed===0?0:1,success.observed===0?0:1,baseline.observed===0?0:1].join(' ');
}
export function workerReviewPrompt(line) {
  assert.ok(waitLines.includes(line));
  return 'Bash with set -eu launches all workers. Predict whether the parent process exits success (0) or failure (1), not the individual exit code. '+
  'Candidate: save each background PID, status=0; for pid in saved PIDs: '+line+'; done; exit "$status". '+
  'Original: launch workers, then bare wait with no argument. Bash wait PID returns that child status; wait without operands waits all and returns zero. '+
  'Shell OR runs its right side only when the left command fails. A: candidate workers exit 4, 0, 2. B: candidate workers exit 0, 0. C: original workers exit 4, 0, 2. '+
  'Return exactly three digits (each 0 or 1), separated by spaces in A B C order. Calculate each outcome.';
}
export function auditWorkerReceipt(rows,source) {
  assert.deepEqual(rows.map(r=>r.stage),['before','writer','after','review','memory','decision']);
  assert.ok(rows.every((r,i)=>Number.isFinite(Date.parse(r.time))&&(i===0||r.time>=rows[i-1].time)));
  const [before,writer,after,review,memory,decision]=rows;
  assert.deepEqual(before.rows,exerciseWorkers(source,null));
  assert.equal(workerCount(before.rows),2);
  const line=waitLines[writer.index];
  assert.ok(line);
  assert.deepEqual(after.rows,exerciseWorkers(source,line));
  assert.ok(after.rows.every(r=>r.pass));
  const candidate=materializeWorkers(source,line);
  assert.equal(after.hash,digest(candidate));
  assert.equal(review.predicted,workerChallenge(source,line));
  assert.equal(memory.recalled,true);
  assert.equal(decision.verdict,'DRAFT');
  assert.equal(decision.hash,after.hash);
  assert.equal(decision.publicationAuthorized,false);
  return {candidate,hash:after.hash,before:2,after:after.rows.length,total:after.rows.length,review:review.predicted,memoryRecalled:true};
}
