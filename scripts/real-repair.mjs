import { repairReal, guardPattern, TARGET } from '../src/real-repair.mjs';
import { guardProvider } from '../src/provider.mjs';

export async function liveRepair({ get=fetch, dir, model, emit = console.log }) {
  const url='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
  const response=await get(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw Error('Pinned public source unavailable');
  const source=await response.text();
  return repairReal({source,dir,model,emit});
}

if (import.meta.main) {
  const model=guardProvider({writerHome:process.env.NIGHTGUARD_WRITER_HOME, pattern:guardPattern});
  const result = await liveRepair({dir:process.argv[2],model,emit:row=>console.log(JSON.stringify(row))});
  console.log(JSON.stringify({stage:'decision',result}));
  if(result.verdict!=='DRAFT') process.exitCode=2;
}
