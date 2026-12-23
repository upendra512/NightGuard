import assert from 'node:assert/strict';
import { TARGET,commands,challenge,count,exercise,materialize,passed } from './tx-type-repair.mjs';
import { digest } from './repair.mjs';

export const heldRun=51375575204;
export const heldDir='runs/2026-12-23-tx-type-repair-51375575204';
const heldHash='e801aad3b7714bcd28ddd48982a99e72ce6e015c0aa14959c9ca12ce1f674d6c';
export const reviewCases=Object.freeze([
  challenge,
  Object.freeze(['witness_v0_scripthash','pubkeyhash','nulldata']),
  Object.freeze(['scripthash','scripthash','nulldata']),
]);
export const reviewCommands=Object.freeze([commands[3],commands[0]]);
function assertChronology(rows,stages) {
  assert.deepEqual(rows.map(r=>r.stage),stages);
  let last=-Infinity;
  for(const row of rows) {
    const t=Date.parse(row.time);
    assert.ok(Number.isFinite(t)&&t>=last);
    last=t;
  }
}
export function recoverHeldCandidate(rows,source) {
  assertChronology(rows,['before','writer','after','review','decision']);
  const [before,writer,after,review,decision]=rows;
  assert.equal(digest(source),TARGET.sourceHash);
  assert.deepEqual(before.rows,exercise(source,commands[0]));
  assert.equal(passed(before.rows),3);
  assert.equal(writer.index,3);
  assert.deepEqual(after.rows,exercise(source,commands[writer.index]));
  assert.ok(after.rows.every(r=>r.pass));
  const candidate=materialize(source,commands[writer.index]);
  assert.equal(after.hash,heldHash);
  assert.equal(digest(candidate),heldHash);
  assert.equal(review.candidate,count(commands[3],challenge));
  assert.equal(review.baseline,1);
  assert.notEqual(review.baseline,count(commands[0],challenge));
  assert.equal(decision.verdict,'HOLD');
  assert.equal(decision.reason,'REVIEW');
  return {candidate,hash:heldHash,sourceHash:TARGET.sourceHash};
}
export function reviewPrompt(values,command) {
  assert.ok(reviewCommands.includes(command));
  const input=values.map(v=>JSON.stringify(v)).join('\n');
  return 'Predict stdout of this POSIX-shell grep command, reading the three separate input lines below. '+
    'grep -c prints the NUMBER OF MATCHING LINES; without -x a substring anywhere in the line matches. '+
    'The -x option requires the entire line to match the pattern. Escaped double quotes in the shell command are literal characters of the pattern. '+
    'Do not assume -x if it is not present. Count lines, not occurrences or exit status.\nINPUT:\n'+input+
    '\nCOMMAND: '+command+'\nReturn just the integer printed by grep (0, 1, 2 or 3).';
}
export function auditReReview(rows,heldRows,source) {
  const recovery=recoverHeldCandidate(heldRows,source);
  assertChronology(rows,['recovered',...Array(6).fill('prediction'),'memory','decision']);
  assert.equal(rows[0].heldRun,heldRun);
  assert.equal(rows[0].hash,recovery.hash);
  let cursor=1;
  for(let i=0;i<reviewCases.length;i++) {
    for(let j=0;j<reviewCommands.length;j++) {
      const row=rows[cursor++];
      assert.equal(row.case,i);
      assert.equal(row.command,j);
      assert.equal(row.predicted,count(reviewCommands[j],reviewCases[i]));
    }
  }
  assert.equal(rows[cursor].recalled,true);
  const decision=rows[cursor+1];
  assert.equal(decision.verdict,'DRAFT');
  assert.equal(decision.hash,recovery.hash);
  assert.equal(decision.publicationAuthorized,false);
  return {...recovery,review:6,total:6,memoryRecalled:true};
}

// Audit the actual second HOLD without treating a rejected review as success.
export function auditHeldReReview(rows,heldRows,source) {
  const recovery=recoverHeldCandidate(heldRows,source);
  assertChronology(rows,['recovered',...Array(6).fill('prediction'),'decision']);
  assert.equal(rows[0].heldRun,heldRun);
  assert.equal(rows[0].hash,recovery.hash);
  const expected=reviewCases.flatMap(values=>reviewCommands.map(command=>count(command,values)));
  const predicted=rows.slice(1,-1).map((row,i)=>{
    assert.equal(row.case,Math.floor(i/reviewCommands.length));
    assert.equal(row.command,i%reviewCommands.length);
    assert.ok(Number.isInteger(row.predicted)&&row.predicted>=-1&&row.predicted<=3);
    return row.predicted;
  });
  const matched=predicted.filter((n,i)=>n===expected[i]).length;
  assert.ok(matched<expected.length);
  assert.equal(rows.at(-1).verdict,'HOLD');
  assert.equal(rows.at(-1).reason,'REVIEW');
  assert.equal(rows.at(-1).publicationAuthorized,false);
  return {verdict:'HOLD',expected,predicted,matched,total:expected.length,publicationAuthorized:false};
}
