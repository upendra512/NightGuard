import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { contextAdvice,rememberContext,contextExperiment,requireContextProfiles } from './sonar-context-common.mjs';
import { contextWriterProvider,reviewerProvider } from '../src/provider.mjs';
import { digest } from '../src/repair.mjs';

export const FIRST_ATTEMPT_HASH='ffda871e402f968af739abbaef8f4b4d3ff2775b0a446e4d9ffd8cd7a9f0de69';
export const SOURCE_HASH='a2d4b540bc1966d002b90084459418d706de817b26f911f08f3e247a4b00c164';
const signature='export async function publishForkDraft({ rows, source, tests, runId, transport }) {\n';
const first='  const plan=prepareForkDraft({rows,source,tests,runId});\n';
export const proposals=Object.freeze([
  'return resumeDraftPublication({ plan, transport });',
  'return resumeDraftPublication({ transport, plan });',
  'return resumeDraftPublication({ plan: transport, transport: plan });',
]);
export function materialize(source,reply){
  if(digest(source)!==SOURCE_HASH||!proposals.includes(reply))throw Error('Invalid revision or proposal');
  const index=source.indexOf(signature);
  if(index<0||!source.startsWith(first,index+signature.length))throw Error('Unexpected source layout');
  return "import { resumeDraftPublication } from './draft-resume.mjs';\n"+source.slice(0,index)+signature+first+'  '+reply+'\n}\n';
}
const rowsValid=rows=>Array.isArray(rows)&&rows.length===3&&rows.every((r,i)=>r.stopAt===['branch','advance','draft'][i]&&r.killed===true);
// Retry only a known, archived deterministic writer failure. A reviewer HOLD
// is final. The previous live attempt remains an immutable separate receipt.
export function verifiedFeedback(text) {
  if(digest(text)!==FIRST_ATTEMPT_HASH)throw Error('Prior live receipt mismatch');
  const rows=text.trim().split('\n').map(JSON.parse);
  if(rows.length!==4||rows[1].index!==2||rows[3].verdict!=='HOLD'||rows[3].reason!=='RECOVERY')
    throw Error('No eligible writer failure');
  return {priorHash:FIRST_ATTEMPT_HASH,priorWriter:2,attempt:2};
}
export async function publicationPilot({source,writer,reviewer,probe,dir,prior,emit=()=>{}}){
  if(digest(source)!==SOURCE_HASH||writer.id===reviewer.id)throw Error('Require pinned source and separate providers');
  const before=await probe(source);
  emit({stage:'before',runs:before});
  if(!rowsValid(before)||before.some(r=>r.pass!==false||r.exit!==2))return {verdict:'HOLD',reason:'BASELINE'};
  const feedback=prior===undefined?undefined:verifiedFeedback(prior);
  if(feedback)emit({stage:'feedback',...feedback});
  const instruction=feedback
    ? 'The previous Tirion patch was '+proposals[2]+'. Its three crash probes failed before any mutation, exit 2, because it swapped plan with transport. In JS object shorthand { plan } is equivalent to { plan: plan }, and { transport } is equivalent to { transport: transport }. Keep the already verified plan separate from the transport. Return a single return statement calling resumeDraftPublication with an object using shorthand for both properties. Do not reuse the failed patch. No markdown.'
    : 'Existing publishForkDraft repeats branch creation after a crash. A verified resumeDraftPublication helper expects an object with the approved plan and owner-authorized transport. The plan was already computed by prepareForkDraft. Return one JS statement: return the helper call, passing plan and transport under their own property names; do not swap them. No markdown.';
  const reply=await contextAdvice(writer,'Tirion publication repair writer',
    instruction,proposals);
  const index=proposals.indexOf(reply);
  emit({stage:'writer',index});
  if(index<0)return {verdict:'HOLD',reason:'WRITER'};
  const candidate=materialize(source,reply);
  const after=await probe(candidate);
  emit({stage:'after',runs:after,hash:digest(candidate)});
  if(!rowsValid(after)||!after.every(r=>r.pass===true))return {verdict:'HOLD',reason:'RECOVERY'};
  const advice=await contextAdvice(reviewer,'Independent repair reviewer',
    'Review the exact integration statement: '+reply+' The helper reconciles the exact branch and draft against the approved source plan, verifies the parent/diff/file hashes, reads the base and ref again, and never merges. Independent process tests killed the publisher after branch creation, ref advancement, and opening a draft. The old code failed all three restarts; the candidate completed all three with one draft and zero duplicated mutations. Does it pass the approved plan and transport under the correct property names? KEEP if correct; REVIEW if uncertain.', ['KEEP','REVIEW']);
  emit({stage:'review',advice});
  if(advice!=='KEEP')return {verdict:'HOLD',reason:'REVIEW'};
  const hash=digest(candidate);
  const recalled=await rememberContext(dir,'draft-publication-repair',JSON.stringify({hash,before,after,advice}));
  emit({stage:'memory',recalled});
  return {verdict:recalled?'DRAFT':'HOLD',hash,recalled,proposal:index,publicationAuthorized:false};
}
if(import.meta.main){
  if(process.argv[2]==='--grammar')console.log('root ::= '+proposals.map(p=>JSON.stringify(p)).join(' | '));
  else {
    if(process.env.GITHUB_ACTIONS!=='true')throw Error('Use an isolated Actions checkout');
    const {writerHome,reviewHome}=requireContextProfiles(),dir='.nightguard/draft-publication';
    const sourcePath=fileURLToPath(new URL('../src/real-draft.mjs',import.meta.url));
    const probePath=fileURLToPath(new URL('../test/fixtures/draft-publication-probe.mjs',import.meta.url));
    const original=readFileSync(sourcePath,'utf8');
    const probe=bytes=>{
      writeFileSync(sourcePath,bytes);
      const child=spawnSync(process.execPath,[probePath],{encoding:'utf8',timeout:240000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
      if(child.status!==0)throw Error('Crash probe failed to run');
      return JSON.parse(child.stdout.trim());
    };
    mkdirSync(dir,{recursive:true,mode:0o700});
    try {
      process.exitCode=await contextExperiment({dir,success:'DRAFT',failure:{publicationAuthorized:false},
        run:async emit=>{
          const prior=readFileSync(new URL('../runs/draft-publication-2026-12-23-first/events.jsonl',import.meta.url),'utf8');
          const result=await publicationPilot({source:original,dir,probe,emit,prior,
            writer:contextWriterProvider({profileHome:writerHome,proposals}),
            reviewer:reviewerProvider({profileHome:reviewHome})});
          if(result.verdict==='DRAFT')writeFileSync(dir+'/candidate.mjs',materialize(original,proposals[result.proposal]),{mode:0o600});
          return result;
        }});
    }finally {writeFileSync(sourcePath,original);}
  }
}
