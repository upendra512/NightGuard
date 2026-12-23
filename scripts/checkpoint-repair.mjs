import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runAgent } from '@future-agi/omega-sdk';
import { checkpointProvider, reviewerProvider } from '../src/provider.mjs';
import { buildCheckpointCandidate, isCheckpointProbe, BASELINE_HASH, options } from '../src/checkpoint-repair.mjs';
import { digest } from '../src/repair.mjs';

const sourcePath=fileURLToPath(new URL('../src/real-repair.mjs',import.meta.url));
const probePath=fileURLToPath(new URL('../test/fixtures/checkpoint-probe.mjs',import.meta.url));
const receiptPath=fileURLToPath(new URL('../.nightguard/checkpoint-pilot/',import.meta.url));
const journalPath=fileURLToPath(new URL('../.nightguard/checkpoint-pilot/events.jsonl',import.meta.url));

async function ask(model,name,prompt){
  try{return (await runAgent({name,instructions:'Return only the requested format. No tools.',model:model.id,tools:[]},prompt,{providers:[model]})).content;}
  catch{return 'UNAVAILABLE';}
}

export async function checkpointRepair({source,writer,reviewer,probe,emit=()=>{}}){
  if(digest(source)!==BASELINE_HASH)throw Error('Pinned baseline changed');
  const before=await probe(source);
  emit({stage:'before',checks:before.totalChecks,first:before.firstChecks,modelCalls:before.modelCalls,killed:before.killed});
  if(!isCheckpointProbe(before,4))return {draft:false,reason:'BASELINE_NOT_REPRODUCED'};
  const response=await ask(writer,'Independent checkpoint code writer',
    "Write checkpoint statements. In repairReal, receipt(dir,key,check(input)) eagerly reruns a completed check. "+
    "The existing async once(dir,key,()=>check(input)) loads the saved value or runs and atomically saves it. "+
    "The first live writer returned both eager statements unchanged. Its real SIGKILL probe measured 4 checks, not the required 2. "+
    "Use deferred callbacks for both stages so a saved receipt is loaded without running the check. "+
    "Preserve keys and inputs. Return the rewritten two declarations, one per line, only. "+
    "Original: const before = receipt(dir,'before',check(source));\nconst after = receipt(dir, 'after-'+attempt, check(candidate));");
  const variant=options.indexOf(response);
  emit({stage:'writer',variant});
  if(variant<=0)return {draft:false,reason:'WRITER_UNAVAILABLE_OR_INVALID'};
  const candidate=buildCheckpointCandidate(source,response);
  const after=await probe(candidate);
  emit({stage:'after',checks:after.totalChecks,first:after.firstChecks,modelCalls:after.modelCalls,killed:after.killed,memory:after.memory});
  if(!isCheckpointProbe(after,2))return {draft:false,reason:'RECOVERY_PROBE_FAILED'};
  const opinion=await ask(reviewer,'Independent checkpoint reviewer',
    'Review a bounded source change for correctness. The old eager receipt calls execute both tests on every resume. '+
    'The existing once helper reads a saved receipt without running its callback; if absent it runs and atomically saves. '+
    'Exact candidate: '+response+'. Actual independent process test: SIGKILL after completed checks; '+
    'two checks at kill, two total after restart, three total model calls (triage, writer, review), saved memory recalled. '+
    'KEEP means the changed code and test evidence implement exactly-once completed checks. REVIEW means an unresolved concern. One word.');
  emit({stage:'review',code:['KEEP','REVIEW','INVALID','UNAVAILABLE','UPGRADE'].indexOf(opinion)});
  if(opinion!=='KEEP')return {draft:false,reason:'REVIEW_NOT_APPROVED'};
  return {draft:true,candidate,hash:digest(candidate)};
}

if(import.meta.main){
  if(process.env.GITHUB_ACTIONS!=='true')throw Error('Run the mutation pilot only in a disposable Actions checkout');
  const original=readFileSync(sourcePath,'utf8');
  const source=readFileSync(new URL('../test/fixtures/checkpoint-baseline.txt',import.meta.url),'utf8');
  mkdirSync(receiptPath,{recursive:true,mode:0o700});
  const emit=row=>{appendFileSync(journalPath,JSON.stringify(row)+'\n',{flush:true,mode:0o600});console.log(JSON.stringify(row));};
  const probe=bytes=>{
    // Only the pinned source or a generated candidate from the finite grammar
    // is executed; all other contents fail before this callback is reached.
    writeFileSync(sourcePath,bytes);
    const child=spawnSync(process.execPath,[probePath],{encoding:'utf8',timeout:90000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
    if(![0,1].includes(child.status))throw Error('Crash probe process unavailable');
    return JSON.parse(child.stdout.trim());
  };
  try{
    const result=await checkpointRepair({source,probe,emit,
      writer:checkpointProvider({writerHome:process.env.NIGHTGUARD_WRITER_HOME}),
      reviewer:reviewerProvider({profileHome:process.env.NIGHTGUARD_REVIEWER_HOME})});
    emit({stage:'decision',draft:result.draft,reason:result.draft?'APPROVED':result.reason});
    if(result.draft)writeFileSync(new URL('../.nightguard/checkpoint-pilot/candidate.mjs',import.meta.url),result.candidate,{mode:0o600});
    else process.exitCode=2;
  }finally{writeFileSync(sourcePath,original);}
}
