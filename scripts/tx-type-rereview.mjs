import { readFileSync,writeFileSync } from 'node:fs';
import { contextAdvice,rememberContext,contextExperiment } from './sonar-context-common.mjs';
import { contextWriterProvider } from '../src/provider.mjs';
import { TARGET,count } from '../src/tx-type-repair.mjs';
import { heldRun,heldDir,recoverHeldCandidate,reviewCases,reviewCommands,reviewPrompt } from '../src/tx-type-rereview.mjs';
const numeric=['0','1','2','3'];
export async function rereview({source,heldRows,reviewer,dir,emit=()=>{}}) {
  const recovery=recoverHeldCandidate(heldRows,source);
  emit({stage:'recovered',heldRun,hash:recovery.hash});
  const predictions=[];
  for(let i=0;i<reviewCases.length;i++) {
    for(let j=0;j<reviewCommands.length;j++) {
      const answer=await contextAdvice(reviewer,'Independent grep stdout prediction',
        reviewPrompt(reviewCases[i],reviewCommands[j]),numeric);
      const predicted=numeric.includes(answer)?Number(answer):-1;
      predictions.push({case:i,command:j,predicted});
      emit({stage:'prediction',case:i,command:j,predicted});
    }
  }
  if(!predictions.every(p=>p.predicted===count(reviewCommands[p.command],reviewCases[p.case])))
    return {verdict:'HOLD',reason:'REVIEW',publicationAuthorized:false};
  const recalled=await rememberContext(dir,'tx-type-rereview',JSON.stringify({heldRun,hash:recovery.hash,predictions}));
  emit({stage:'memory',recalled});
  if(recalled)writeFileSync(dir+'/candidate.sh',recovery.candidate,{mode:0o600});
  return {verdict:recalled?'DRAFT':'HOLD',hash:recovery.hash,publicationAuthorized:false};
}
if(import.meta.main) {
  const profileHome=process.env.TIRION_HOME;
  if(!profileHome)throw Error('Independent reviewer profile required');
  const heldRows=readFileSync(heldDir+'/events.jsonl','utf8').trim().split('\n').map(line=>JSON.parse(line));
  const loc='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
  const res=await fetch(loc,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!res.ok)throw Error('Pinned source unavailable');
  const source=await res.text();
  const dir='.nightguard/tx-type-rereview';
  process.exitCode=await contextExperiment({dir,success:'DRAFT',failure:{publicationAuthorized:false},run:emit=>
    rereview({source,heldRows,dir,emit,reviewer:contextWriterProvider({profileHome,proposals:numeric})})});
}
