import { readFileSync,mkdirSync,writeFileSync,appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { runAgent } from '@future-agi/omega-sdk';
import { FileMemoryStore,createMemoryRecord } from '@future-agi/omega-memory';
import { auditContext,proposals,materialize,baselineSource } from './sonar-context-pilot.mjs';
import { digest } from '../src/repair.mjs';
import { contextWriterProvider,reviewerProvider } from '../src/provider.mjs';

// This is a separate advisory evaluation of a human-authorized correction.
// It cannot publish, cannot change the earlier live HOLD, and never treats a
// calibrated model as a release gate.
async function ask(model,name,prompt,allowed) {
  try {
    const {content}=await runAgent({name,instructions:'Return only requested format. No tools.',model:model.id,tools:[]},
      prompt,{providers:[model]});
    return allowed.includes(content)?content:'INVALID';
  } catch {return 'UNAVAILABLE';}
}
export async function reviewPanel({source,dir,writer,reviewer,emit=()=>{}}) {
  if(writer.id===reviewer.id)throw Error('Independent reviewer required');
  const audit=await auditContext();
  const currentHash=digest(source);
  const candidate=audit.variants.find(v=>v.hash===currentHash&&v.passed===v.total);
  if(!candidate || source!==materialize(baselineSource(),proposals[candidate.index]))
    throw Error('Expected exact independently verified correction');
  emit({stage:'source',hash:currentHash,before:audit.before.passed,after:candidate.passed,total:candidate.total});
  const expression=await ask(writer,'Advisory source writer',
    "Generate a JS conjunction requiring exactly one id, exactly one desired selector (branch if "+
    "pullRequest is undefined, otherwise pullRequest), and no other selector. Use "+
    "url.searchParams.getAll('id').length === 1; "+
    "url.searchParams.getAll(pullRequest === undefined ? 'branch' : 'pullRequest').length === 1; "+
    "!url.searchParams.has(pullRequest === undefined ? 'pullRequest' : 'branch'). "+
    "Join all required terms with && in a single expression, without punctuation or markdown.",proposals);
  const selected=proposals.indexOf(expression);
  emit({stage:'writer',selected,matched:selected===candidate.index});
  const outcomes=[];
  // Fixed near-miss controls and the real correction are evaluated without
  // supplying expected labels to the independent reviewer.
  for(const index of [2,candidate.index,5]) {
    const row=audit.variants[index];
    const advice=await ask(reviewer,'Independent context assessor',
      'Review this inserted condition: '+proposals[index]+'. Original code already validates exact values, app and SHA. '+
      'Requirement: one id, one wanted branch/PR selector, zero opposite selector. A separate 54-case replay '+
      'has '+row.passed+'/54 passing, '+row.falseClears+' false clears. KEEP only if whole requirement passes. '+
      'REVIEW for any false clear. This is advisory calibration, not release approval.', ['KEEP','REVIEW']);
    const expected=row.passed===row.total?'KEEP':'REVIEW';
    const result={stage:'challenge',index,advice,expected};
    outcomes.push(result);
    emit(result);
  }
  const matched=outcomes.filter(x=>x.advice===x.expected).length;
  const content=JSON.stringify({sourceHash:currentHash,selected,outcomes});
  const path=join(dir,'memory.json');
  const record=await new FileMemoryStore(path).put(createMemoryRecord({
    scope:'user',ownerId:'nightguard-context-panel',content,tags:['sonar-context-panel'],importance:0.9,
  }));
  const recalled=(await new FileMemoryStore(path).get(record.id,{identity:{ownerId:'nightguard-context-panel'}}))?.content===content;
  emit({stage:'memory',recalled});
  return {verdict:selected===candidate.index&&matched===3&&recalled?'CALIBRATED':'HOLD',
    writerMatched:selected===candidate.index,matched,total:3,recalled,sourceHash:currentHash,
    publicationAuthorized:false};
}
if(import.meta.main) {
  if(!process.env.NIGHTGUARD_WRITER_HOME||!process.env.NIGHTGUARD_REVIEWER_HOME)throw Error('Require separate local profiles');
  const dir='.nightguard/sonar-context-panel';
  mkdirSync(dir,{recursive:true,mode:0o700});
  const journal=join(dir,'events.jsonl');
  writeFileSync(journal,'',{flag:'wx',mode:0o600});
  const emit=row=>{
    const event={time:new Date().toISOString(),...row};
    appendFileSync(journal,JSON.stringify(event)+'\n',{flush:true});
    console.log(JSON.stringify(event));
  };
  try {
    const result=await reviewPanel({source:readFileSync(new URL('../src/github.mjs',import.meta.url),'utf8'),
      dir,emit,writer:contextWriterProvider({profileHome:process.env.NIGHTGUARD_WRITER_HOME,proposals}),
      reviewer:reviewerProvider({profileHome:process.env.NIGHTGUARD_REVIEWER_HOME})});
    emit({stage:'decision',...result});
    if(result.verdict!=='CALIBRATED')process.exitCode=2;
  } catch {
    emit({stage:'decision',verdict:'HOLD',reason:'EXECUTION_FAILED',publicationAuthorized:false});
    process.exitCode=1;
  }
}
