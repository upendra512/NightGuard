import { appendFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { repairReal, guardPattern, guardOptions, TARGET } from '../src/real-repair.mjs';
import { guardProvider, reviewerProvider } from '../src/provider.mjs';

export async function liveRepair({ get=fetch, dir, model, reviewer, emit = () => {} }) {
  const url='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
  const response=await get(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Pinned public source unavailable');
  const source=await response.text();
  return repairReal({source,dir,model,reviewer,emit});
}

// Logs expose only closed enumerations and numeric/boolean test facts. Exact
// receipts (including fixed sample outputs) remain in the private artifact.
export function publicEvent(row) {
  switch(row.stage) {
    case 'before': return {stage:'before', passing:row.rows.map(r=>r.pass===true), exits:row.rows.map(r=>Number.isInteger(r.status)?r.status:-1)};
    case 'diagnosis': return {stage:'diagnosis', code:['UPGRADE','KEEP','REVIEW','INVALID','UNAVAILABLE'].indexOf(row.diagnosis)};
    case 'writer': return {stage:'writer', attempt:Number(row.attempt), guardCode:guardOptions.indexOf(row.guard)};
    case 'after': return {stage:'after', attempt:Number(row.attempt), passing:row.rows.map(r=>r.pass===true), exits:row.rows.map(r=>Number.isInteger(r.status)?r.status:-1)};
    case 'review': return {stage:'review', attempt:Number(row.attempt), code:['KEEP','REVIEW','INVALID','UNAVAILABLE','UPGRADE'].indexOf(row.review)};
    case 'memory': return {stage:'memory', recalled:row.memory.recalled===true};
    case 'decision': return {stage:'decision', draft:row.result.verdict==='DRAFT',
      attempt:row.result.verdict==='DRAFT'?Number(row.result.attempt):0};
    default: throw Error('Unexpected repair stage');
  }
}
// A resumed process sees the completed stages again. The durable journal must
// contain each distinct receipt exactly once; conflicting replay is a HOLD.
export function appendStageOnce(journal,row,append) {
  const previous=journal.find(r=>r.stage===row.stage&&r.attempt===row.attempt);
  if(previous){
    if(JSON.stringify(previous)!==JSON.stringify(row))throw Error('Conflicting replay receipt');
    return false;
  }
  append(row);
  journal.push(row);
  return true;
}

if (import.meta.main) {
  // This is a fixed checkout-owned destination, never taken from CLI/model input.
  const dir=fileURLToPath(new URL('../.nightguard/real-repair/',import.meta.url));
  const events=fileURLToPath(new URL('../.nightguard/real-repair/events.jsonl',import.meta.url));
  mkdirSync(dir,{recursive:true,mode:0o700});
  const model=guardProvider({writerHome:process.env.NIGHTGUARD_WRITER_HOME, pattern:guardPattern});
  const onFailure=reason=>{
    if (reason==='CONTEXT') console.log('Reviewer diagnostic: context limit');
    else if (reason==='TIMEOUT') console.log('Reviewer diagnostic: timeout');
    else if (reason==='CLI_MISSING') console.log('Reviewer diagnostic: CLI unavailable');
    else console.log('Reviewer diagnostic: other provider failure');
  };
  const reviewer=process.env.NIGHTGUARD_REVIEWER_HOME
    ? reviewerProvider({profileHome:process.env.NIGHTGUARD_REVIEWER_HOME,onFailure}) : model;
  const journal=existsSync(events)?readFileSync(events,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];
  const publish=row=>{
    if(appendStageOnce(journal,row,item=>appendFileSync(events,JSON.stringify(item)+'\n',{mode:0o600,flush:true})))
      console.log(JSON.stringify(publicEvent(row)));
  };
  const result = await liveRepair({dir,model,reviewer,emit:publish});
  publish({stage:'decision',result});
  if(result.verdict!=='DRAFT') process.exitCode=2;
}
