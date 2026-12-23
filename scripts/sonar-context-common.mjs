import { mkdirSync,writeFileSync,appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { runAgent } from '@future-agi/omega-sdk';
import { FileMemoryStore,createMemoryRecord } from '@future-agi/omega-memory';

export async function contextAdvice(model,name,prompt,allowed) {
  try {
    const {content}=await runAgent({name,instructions:'Return only the requested format. No tools.',
      model:model.id,tools:[]},prompt,{providers:[model]});
    return allowed.includes(content)?content:'INVALID';
  } catch {return 'UNAVAILABLE';}
}
export async function rememberContext(dir,ownerId,content) {
  const path=join(dir,'memory.json');
  const record=await new FileMemoryStore(path).put(createMemoryRecord({
    scope:'user',ownerId,content,tags:[ownerId],importance:0.9,
  }));
  return (await new FileMemoryStore(path).get(record.id,{identity:{ownerId}}))?.content===content;
}

// Both protocols need the same append-only lifecycle, not two copies of it.
// A workflow cannot overwrite an existing journal or pretend a crash passed.
export async function contextExperiment({dir,run,success,failure={},print=console.log}) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const journal=join(dir,'events.jsonl');
  writeFileSync(journal,'',{flag:'wx',mode:0o600});
  const emit=row=>{
    const event={time:new Date().toISOString(),...row};
    appendFileSync(journal,JSON.stringify(event)+'\n',{flush:true});
    print(JSON.stringify(event));
  };
  try {
    const result=await run(emit);
    emit({stage:'decision',...result});
    return result.verdict===success?0:2;
  } catch {
    emit({stage:'decision',verdict:'HOLD',reason:'EXECUTION_FAILED',...failure});
    return 1;
  }
}
export function requireContextProfiles(env=process.env) {
  if(!env.NIGHTGUARD_WRITER_HOME||!env.NIGHTGUARD_REVIEWER_HOME)throw Error('Require independent local profiles');
  return {writerHome:env.NIGHTGUARD_WRITER_HOME,reviewHome:env.NIGHTGUARD_REVIEWER_HOME};
}
