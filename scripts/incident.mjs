import { mkdirSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { FileMemoryStore, createMemoryRecord } from '@future-agi/omega-memory';
import { investigateIncident, validateIncident } from '../src/incident.mjs';
import { incidentProvider } from '../src/provider.mjs';

const repo = 'upendra512/NightGuard';
export const pilotTargets = Object.freeze([
  {repo,run:51271248089,attempt:1},
  {repo,run:51114363192,attempt:1},
  {repo,run:51272873813,attempt:1},
]);

export function parseTarget(args) {
  if (args.length !== 3 || !/^[1-9]\d*$/.test(args[1]) || !/^[1-9]\d*$/.test(args[2]))
    throw Error('Usage: npm run triage -- owner/repo run-id attempt');
  return validateIncident({repo:args[0],run:Number(args[1]),attempt:Number(args[2])});
}
export async function pilot({model,get=fetch,token,dir,emit=()=>{}}) {
  mkdirSync(dir,{recursive:true,mode:0o700});
  const journal=join(dir,'events.jsonl');
  appendFileSync(journal,'',{flag:'wx',mode:0o600});
  const record=row=>{
    const event={time:new Date().toISOString(),...row};
    appendFileSync(journal,JSON.stringify(event)+'\n',{mode:0o600,flush:true});
    emit(event);
  };
  const results=[];
  for (const target of pilotTargets) {
    const result=await investigateIncident({target,model,get,token});
    record({stage:'incident',result});
    results.push(result);
  }
  // Actual Omega memory persists the normalized records. A fresh store must
  // recall them exactly; no raw logs or model-generated free text are saved.
  const content=JSON.stringify(results);
  const path=join(dir,'memory.json');
  const memory=await new FileMemoryStore(path).put(createMemoryRecord({
    scope:'user',ownerId:'nightguard-incident',content,tags:['incident'],importance:0.9,
  }));
  const recalled=await new FileMemoryStore(path).get(memory.id,{identity:{ownerId:'nightguard-incident'}});
  const summary={stable:results.filter(r=>r.stable).length,matched:results.filter(r=>r.category===r.advice).length,
    reviewed:results.filter(r=>r.decision==='REVIEW').length,total:results.length,recalled:recalled?.content===content};
  record({stage:'summary',...summary});
  return summary;
}

if(import.meta.main) {
  const args=process.argv.slice(2);
  const model=incidentProvider();
  const token=process.env.NIGHTGUARD_GITHUB_TOKEN;
  try {
    if (args.length===1 && args[0]==='--pilot') {
      const summary=await pilot({model,token,dir:fileURLToPath(new URL('../.nightguard/incident/',import.meta.url)),emit:row=>console.log(JSON.stringify(row))});
      if(summary.stable!==summary.total || summary.matched!==summary.total || !summary.recalled) process.exitCode=2;
    } else {
      const result=await investigateIncident({target:parseTarget(args),model,token});
      console.log(JSON.stringify(result,null,2));
      if(result.decision!=='OBSERVED_SUCCESS')process.exitCode=2;
    }
  } catch {
    console.error('Incident inspection stopped: check explicit run and attempt or local model.');
    process.exitCode=1;
  }
}
