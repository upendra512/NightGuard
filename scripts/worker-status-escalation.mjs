import { readFileSync } from 'node:fs';
import { contextExperiment } from './sonar-context-common.mjs';
import { contextWriterProvider } from '../src/provider.mjs';
import { TARGET } from '../src/tx-type-repair.mjs';
import { waitLines,reviewerAnswers } from '../src/worker-status-repair.mjs';
import { heldWorkerDir,auditWorkerHold,feedbackWriter } from '../src/worker-escalation.mjs';
import { workerRepair } from './worker-status-repair.mjs';
export async function escalatedWorkerRepair({source,heldRows,writer,reviewer,dir,emit=()=>{}}) {
  const held=auditWorkerHold(heldRows,source);
  emit({stage:'prior',run:held.run,hash:held.hash,failure:held.failure});
  return workerRepair({source,dir,emit,writer:feedbackWriter(writer,held),reviewer});
}
if(import.meta.main) {
  const writerHome=process.env.NIGHTGUARD_REVIEWER_HOME,reviewHome=process.env.TIRION_HOME;
  if(!writerHome||!reviewHome||writerHome===reviewHome)throw Error('Independent profiles required');
  const heldRows=readFileSync(heldWorkerDir+'/events.jsonl','utf8').trim().split('\n').map(JSON.parse);
  const url='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
  const result=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw Error('Pinned source unavailable');
  const source=await result.text(),dir='.nightguard/worker-status-escalation';
  process.exitCode=await contextExperiment({dir,success:'DRAFT',failure:{publicationAuthorized:false},run:emit=>
    escalatedWorkerRepair({source,heldRows,dir,emit,
      writer:{...contextWriterProvider({profileHome:writerHome,proposals:waitLines}),id:'strong-7b-writer'},
      reviewer:{...contextWriterProvider({profileHome:reviewHome,proposals:reviewerAnswers}),id:'independent-3b-reviewer'}})});
}
