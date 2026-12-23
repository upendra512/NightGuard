import { readFileSync,writeFileSync } from 'node:fs';
import { contextAdvice,rememberContext,contextExperiment } from './sonar-context-common.mjs';
import { contextWriterProvider } from '../src/provider.mjs';
import { TARGET,commands,materialize,count,exercise,passed,challenge } from '../src/tx-type-repair.mjs';
import { digest } from '../src/repair.mjs';
const counts=['0','1','2','3'];
export async function txRepair({source,writer,reviewer,dir,emit=()=>{}}) {
  if(digest(source)!==TARGET.sourceHash||writer.id===reviewer.id)throw Error('Require pinned source and independent models');
  const before=exercise(source,commands[0]);
  emit({stage:'before',rows:before});
  if(passed(before)===before.length)return {verdict:'HOLD',reason:'BASELINE'};
  const response=await contextAdvice(writer,'Tirion exact script-type counter writer',
    'Bitcoin Core jq emits JSON string lines with literal double quotes, e.g. "scripthash" and "witness_v0_scripthash". The old command grep -c scripthash incorrectly counts both. Write only the replacement grep command before the pipe, retaining count mode, adding exact whole-line matching -x, and escaping the two literal double quotes for the inner POSIX shell. Count only the exact JSON string "scripthash". No pipe or markdown.',commands);
  const index=commands.indexOf(response);
  emit({stage:'writer',index});
  if(index<0)return {verdict:'HOLD',reason:'WRITER'};
  const candidate=materialize(source,response);
  const after=exercise(source,response);
  const hash=digest(candidate);
  emit({stage:'after',rows:after,hash});
  if(!after.every(r=>r.pass))return {verdict:'HOLD',reason:'REGRESSION'};
  const lines=challenge.map(x=>JSON.stringify(x)).join('\n');
  const predict=async command=>{
    const reply=await contextAdvice(reviewer,'Independent grep semantics reviewer',
      'The input to a POSIX shell grep command consists of precisely these three lines:\n'+lines+
      '\nCommand: '+command+'. The shell interprets escaped quotes as literal quotes. How many complete input lines match the command? Return the count as one digit, no explanation.',counts);
    return counts.includes(reply)?Number(reply):-1;
  };
  const candidateCount=await predict(response);
  const baselineCount=await predict(commands[0]);
  emit({stage:'review',candidate:candidateCount,baseline:baselineCount});
  if(candidateCount!==count(response,challenge)||baselineCount!==count(commands[0],challenge)||
    candidateCount===baselineCount)return {verdict:'HOLD',reason:'REVIEW'};
  const recalled=await rememberContext(dir,'tx-type-repair',JSON.stringify({target:TARGET,hash,before,after,candidateCount,baselineCount}));
  emit({stage:'memory',recalled});
  return {verdict:recalled?'DRAFT':'HOLD',hash,publicationAuthorized:false};
}
if(import.meta.main) {
  if(process.argv[2]==='--grammar')console.log('root ::= '+commands.map(c=>JSON.stringify(c)).join(' | '));
  else {
    const writerHome=process.env.NIGHTGUARD_TX_WRITER_HOME,reviewHome=process.env.TIRION_HOME;
    if(!writerHome||!reviewHome||writerHome===reviewHome)throw Error('Independent profiles required');
    const dir='.nightguard/tx-type-repair';
    const loc='https://raw.githubusercontent.com/'+TARGET.repo+'/'+TARGET.base+'/'+TARGET.path;
    const res=await fetch(loc,{redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('Pinned source unavailable');
    const source=await res.text();
    process.exitCode=await contextExperiment({dir,success:'DRAFT',failure:{publicationAuthorized:false},run:async emit=>{
      const result=await txRepair({source,dir,emit,
        writer:{...contextWriterProvider({profileHome:writerHome,proposals:commands}),id:'tirion-tx-writer'},
        reviewer:{...contextWriterProvider({profileHome:reviewHome,proposals:counts}),id:'tirion-tx-reviewer'}});
      if(result.verdict==='DRAFT') {
        const winner=commands.find(c=>digest(materialize(source,c))===result.hash);
        writeFileSync(dir+'/candidate.sh',materialize(source,winner),{mode:0o600});
      }
      return result;
    }});
  }
}
