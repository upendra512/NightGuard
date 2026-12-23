import { writeFileSync } from 'node:fs';
import { contextAdvice,rememberContext,contextExperiment } from './sonar-context-common.mjs';
import { contextWriterProvider } from '../src/provider.mjs';
import { TARGET } from '../src/tx-type-repair.mjs';
import { waitLines,reviewerAnswers,materializeWorkers,exerciseWorkers,workerCount,workerChallenge,workerReviewPrompt } from '../src/worker-status-repair.mjs';
import { digest } from '../src/repair.mjs';
export async function workerRepair({source,writer,reviewer,dir,emit=()=>{}}) {
  if(digest(source)!==TARGET.sourceHash||writer.id===reviewer.id)throw Error('Require exact source and independent providers');
  const before=exerciseWorkers(source,null);
  emit({stage:'before',rows:before});
  if(workerCount(before)===before.length)return {verdict:'HOLD',reason:'BASELINE'};
  const line=await contextAdvice(writer,'Tirion background-worker failure propagation writer',
    'Complete one line of Bash. A script with set -eu starts background workers and saves each PID. status=0; for pid in saved PIDs; do YOUR LINE; done; exit "$status". '+
    'Wait for EVERY recorded PID. If wait fails (child returned nonzero), set status to 1 and continue waiting. Preserve an existing failure on subsequent successful workers. Return only the one wait statement, no markdown or explanation.',waitLines);
  const index=waitLines.indexOf(line);
  emit({stage:'writer',index});
  if(index<0)return {verdict:'HOLD',reason:'WRITER'};
  const after=exerciseWorkers(source,line);
  const candidate=materializeWorkers(source,line),hash=digest(candidate);
  emit({stage:'after',rows:after,hash});
  if(!after.every(r=>r.pass))return {verdict:'HOLD',reason:'REGRESSION'};
  const predicted=await contextAdvice(reviewer,'Independent Bash worker exit-status predictor',workerReviewPrompt(line),reviewerAnswers);
  emit({stage:'review',predicted});
  if(predicted!==workerChallenge(source,line))return {verdict:'HOLD',reason:'REVIEW'};
  const recalled=await rememberContext(dir,'worker-status-repair',JSON.stringify({target:TARGET,hash,before,after,predicted}));
  emit({stage:'memory',recalled});
  if(recalled)writeFileSync(dir+'/candidate.sh',candidate,{mode:0o600});
  return {verdict:recalled?'DRAFT':'HOLD',hash,publicationAuthorized:false};
}
if(import.meta.main) {
  const grammar=options=>'root ::= '+options.map(c=>JSON.stringify(c)).join(' | ');
  if(process.argv[2]==='--writer-grammar')console.log(grammar(waitLines));
  else if(process.argv[2]==='--reviewer-grammar')console.log(grammar(reviewerAnswers));
  else {
    const writerHome=process.env.TIRION_HOME,reviewHome=process.env.NIGHTGUARD_REVIEWER_HOME;
    if(!writerHome||!reviewHome||writerHome===reviewHome)throw Error('Independent profiles required');
    const url='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
    const result=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!result.ok)throw Error('Pinned source unavailable');
    const source=await result.text(),dir='.nightguard/worker-status-repair';
    process.exitCode=await contextExperiment({dir,success:'DRAFT',failure:{publicationAuthorized:false},run:emit=>
      workerRepair({source,dir,emit,writer:{...contextWriterProvider({profileHome:writerHome,proposals:waitLines}),id:'small-writer'},
        reviewer:{...contextWriterProvider({profileHome:reviewHome,proposals:reviewerAnswers}),id:'strong-reviewer'}})});
  }
}
