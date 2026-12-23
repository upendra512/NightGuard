import { readFileSync, writeFileSync, mkdtempSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runAgent } from '@future-agi/omega-sdk';
import { FileMemoryStore, createMemoryRecord } from '@future-agi/omega-memory';
import { digest } from '../src/repair.mjs';
import { contextWriterProvider, reviewerProvider, tirionProvider } from '../src/provider.mjs';

export const baselineHash = 'f717475304e3c937e386113abc447615bd57a9489b7321d7a95178af274dd912';
const terms = [
  "url.searchParams.getAll('id').length === 1",
  "url.searchParams.getAll(pullRequest === undefined ? 'branch' : 'pullRequest').length === 1",
  "!url.searchParams.has(pullRequest === undefined ? 'pullRequest' : 'branch')",
];
export const proposals = Object.freeze(Array.from({length:7}, (_, i) =>
  terms.filter((_, j) => (i+1) & (1<<j)).join(' && ')));
const anchor = "      url.searchParams.get('id') === project &&\n";
export const baselineSource = () => readFileSync(new URL('../test/fixtures/sonar-context-baseline.txt',import.meta.url),'utf8');

export function materialize(source, expression) {
  if (digest(source)!==baselineHash || !proposals.includes(expression) || source.split(anchor).length!==2)
    throw Error('Unapproved source or expression');
  return source.replace(anchor, expression.split(' && ').map(term=>'      '+term+' &&\n').join('')+anchor);
}

// Actual production function, controlled API responses; no credentials or
// third-party request. The independent oracle is based on parameter counts,
// not the candidate expression. Include valid unique branch and PR controls.
export async function matrix(sonarCheck) {
  const rows=[];
  const sha='a'.repeat(40), project='owner_repo', repo='owner/repo';
  for (const pullRequest of [undefined,4]) {
    const branch=pullRequest===undefined ? 'main' : 'fix/node';
    const wanted=pullRequest===undefined ? 'branch' : 'pullRequest';
    const opposite=pullRequest===undefined ? 'pullRequest' : 'branch';
    for (const ids of [0,1,2]) for (const targets of [0,1,2]) for (const others of [0,1,2]) {
      const u=new URL('https://sonarcloud.io/dashboard');
      for(let i=0;i<ids;i++)u.searchParams.append('id',project);
      for(let i=0;i<targets;i++)u.searchParams.append(wanted,pullRequest===undefined?branch:String(pullRequest));
      for(let i=0;i<others;i++)u.searchParams.append(opposite,pullRequest===undefined?'4':'main');
      const check={name:'SonarCloud Code Analysis',app:{id:12526,slug:'sonarqubecloud'},head_sha:sha,
        status:'completed',conclusion:'success',details_url:u.href};
      const expected=ids===1 && targets===1 && others===0;
      const actual=await sonarCheck({repo,project,sha,branch,pullRequest,
        get:async()=>Response.json({total_count:1,check_runs:[check]})});
      rows.push({mode:wanted,ids,targets,others,expected,actual});
    }
  }
  return {total:rows.length,passed:rows.filter(r=>r.actual===r.expected).length,
    falseClears:rows.filter(r=>r.actual&&!r.expected).length,rows};
}

export async function exercise(source) {
  const original=baselineSource();
  if (digest(source)!==baselineHash && !proposals.some(p=>materialize(original,p)===source))
    throw Error('Unapproved executable source');
  const dir=mkdtempSync(join(tmpdir(),'nightguard-context-'));
  try {
    const target=join(dir,'github.mjs');
    writeFileSync(target,source);
    writeFileSync(join(dir,'sonar.mjs'),readFileSync(new URL('../src/sonar.mjs',import.meta.url)));
    return matrix((await import(pathToFileURL(target).href)).sonarCheck);
  } finally {rmSync(dir,{recursive:true,force:true});}
}
export async function auditContext() {
  const source=baselineSource();
  const before=await exercise(source);
  const variants=[];
  for(const [index,expr] of proposals.entries()) {
    const candidate=materialize(source,expr);
    const {total,passed,falseClears}=await exercise(candidate);
    variants.push({index,hash:digest(candidate),total,passed,falseClears});
  }
  return {baselineHash,before,variants};
}

async function ask(model,name,prompt,allowed) {
  try {
    const {content}=await runAgent({name,instructions:'Return only the requested format. No tools.',
      model:model.id,tools:[]},prompt,{providers:[model]});
    return allowed.includes(content)?content:'INVALID';
  } catch {return 'UNAVAILABLE';}
}
const choices=['KEEP','REVIEW','UPGRADE'];
export async function pilot({triage,writer,reviewer,dir,emit=()=>{}}) {
  if(new Set([triage.id,writer.id,reviewer.id]).size!==3)throw Error('Require distinct providers');
  const audit=await auditContext();
  const {before,variants}=audit;
  emit({stage:'baseline',hash:baselineHash,total:before.total,passed:before.passed,falseClears:before.falseClears});
  emit({stage:'variants',variants});
  if(before.falseClears===0 || variants.filter(v=>v.passed===v.total).length!==1)
    return {verdict:'HOLD',reason:'ORACLE_DISAGREEMENT'};
  const diagnosis=await ask(triage,'Sonar context defect triage',
    'A production corroborator uses URLSearchParams.get to read id and branch or pullRequest. '+
    'Duplicate id, duplicate selector, or both branch and pullRequest currently pass. '+
    'Ambiguous context cannot establish exact official check identity. Controlled API regression found '+
    before.falseClears+' false clears. UPGRADE for a necessary fail-closed repair, KEEP if correct, REVIEW if uncertain.',choices);
  emit({stage:'triage',advice:diagnosis});
  if(diagnosis!=='UPGRADE')return {verdict:'HOLD',reason:'TRIAGE_NOT_APPROVED'};
  const expr=await ask(writer,'Bounded Sonar context writer',
    "Write a JS conjunction to reject ambiguous Sonar dashboard URLs. Require exactly one id, "+
    "exactly one branch when pullRequest is undefined (else one pullRequest), and no opposite selector. "+
    "Use these terms in order: "+terms.join(' ; ')+". Join with &&, one line. Return only the expression.",proposals);
  const variant=proposals.indexOf(expr);
  emit({stage:'writer',variant,status:variant<0?expr:'VALID'});
  if(variant<0)return {verdict:'HOLD',reason:'WRITER_INVALID'};
  const candidate=variants[variant];
  emit({stage:'candidate',...candidate});
  if(candidate.passed!==candidate.total)return {verdict:'HOLD',reason:'REGRESSION'};
  const opinion=await ask(reviewer,'Independent Sonar context reviewer',
    'Review the actual constrained source insertion: '+expr+'. '+
    'The unchanged code checks exact project and selector values, official app, successful exact SHA and HTTPS origin. '+
    'This insertion must reject duplicate project, duplicate desired selector and mixed branch/PR. '+
    'Independent 54-case regression: all 54 pass, zero false clears, both unique controls pass. '+
    'KEEP if the conjunctive insertion satisfies these requirements; REVIEW otherwise. Draft only.',choices);
  emit({stage:'review',advice:opinion});
  const receipt=JSON.stringify({baselineHash,candidate,diagnosis,variant,opinion});
  const memoryPath=join(dir,'memory.json');
  const record=await new FileMemoryStore(memoryPath).put(createMemoryRecord({
    scope:'user',ownerId:'nightguard-context',content:receipt,tags:['sonar-context'],importance:0.9,
  }));
  const recalled=(await new FileMemoryStore(memoryPath).get(record.id,{identity:{ownerId:'nightguard-context'}}))?.content===receipt;
  emit({stage:'memory',recalled});
  if(opinion!=='KEEP'||!recalled)return {verdict:'HOLD',reason:opinion==='KEEP'?'MEMORY_RECALL_FAILED':'REVIEW_NOT_APPROVED'};
  writeFileSync(join(dir,'candidate.mjs'),materialize(baselineSource(),expr),{flag:'wx',mode:0o600});
  return {verdict:'DRAFT',candidateHash:candidate.hash,variant};
}
if(import.meta.main) {
  if(process.argv.includes('--grammar')) {
    console.log('root ::= '+proposals.map(p=>JSON.stringify(p)).join(' | '));
  } else if(process.argv.includes('--live')) {
    if(!process.env.NIGHTGUARD_WRITER_HOME||!process.env.NIGHTGUARD_REVIEWER_HOME)throw Error('Require independent local profiles');
    const dir='.nightguard/sonar-context';
    mkdirSync(dir,{recursive:true,mode:0o700});
    const journal=join(dir,'events.jsonl');
    writeFileSync(journal,'',{flag:'wx',mode:0o600});
    const emit=row=>{
      const event={time:new Date().toISOString(),...row};
      appendFileSync(journal,JSON.stringify(event)+'\n',{flush:true});
      console.log(JSON.stringify(event));
    };
    try {
      const result=await pilot({dir,emit,triage:tirionProvider(),writer:contextWriterProvider({
        profileHome:process.env.NIGHTGUARD_WRITER_HOME,proposals}),reviewer:reviewerProvider({profileHome:process.env.NIGHTGUARD_REVIEWER_HOME})});
      emit({stage:'decision',...result});
      if(result.verdict!=='DRAFT')process.exitCode=2;
    } catch {
      emit({stage:'decision',verdict:'HOLD',reason:'EXECUTION_FAILED'});
      process.exitCode=1;
    }
  } else console.log(JSON.stringify(await auditContext(),null,2));
}
