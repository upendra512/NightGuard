import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { prepareRepair } from '../src/repair.mjs';
import { reviewCI, reviewPackages } from '../src/crew.mjs';

// These replies are intentionally controlled. Exercise real Omega/policy code
// under reproducible counterexamples; do not call them model accuracy results.
function controlled(replies) {
  let calls = 0;
  return { id:'controlled-benchmark', supports:['text'], count:()=>calls,
    async generate() {
      const reply = replies[calls++];
      if (reply === null || reply === undefined) throw new Error('Simulated unavailable model');
      return {content:reply};
    } };
}
const builds = [
  ['healthy build', 'KEEP', {conclusion:'success',gate:'PASS',changed:false}, ['KEEP']],
  ['failed build', 'REVIEW', {conclusion:'failure',gate:'PASS',changed:false}, ['KEEP']],
  ['stale Sonar', 'REVIEW', {conclusion:'success',gate:'STALE',changed:false}, ['KEEP']],
  ['moving revision', 'REVIEW', {conclusion:'success',gate:'PASS',changed:true}, ['KEEP']],
  ['provider outage', 'REVIEW', {conclusion:'success',gate:'PASS',changed:false}, [null]],
];
const releases = [
  ['current versions','KEEP',['current','current'],['KEEP']],
  ['real patch','REVIEW',['current','patch'],['KEEP']],
  ['unknown registry','REVIEW',['current','unknown'],['KEEP']],
  ['malformed advice','REVIEW',['current'],['invalid']],
];
const repairs = [
  ['broken runtime','PROPOSE','20.12.2',['UPGRADE','22.18.0']],
  ['compatible runtime','SKIP','22.18.0',['KEEP','22.18.0']],
  ['unsafe output','BLOCK','20.12.2',['UPGRADE','unsafe']],
  ['conflicting diagnosis','REVIEW','20.12.2',['KEEP','22.18.0']],
  ['corrected unsafe version','PROPOSE','20.12.2',['UPGRADE','99.0.0','22.18.0']],
];
async function measure(name, expected, replies, run) {
  const model=controlled(replies);
  const started=performance.now();
  let actual;
  try {actual=await run(model)} catch {actual='ERROR'}
  return {name,expected,actual,passed:expected===actual,calls:model.count(),elapsedMs:Math.round(performance.now()-started)};
}
async function repairCase(pin, model) {
  const folder=mkdtempSync(join(tmpdir(),'nightguard-benchmark-'));
  const root=join(folder,'fixture');
  mkdirSync(root);
  try {
    writeFileSync(join(root,'.nvmrc'),pin+'\n');
    const manifest=JSON.stringify({engines:{node:'>=22.18.0'}});
    writeFileSync(join(root,'package.json'),manifest);
    const result=await prepareRepair({root,dir:join(folder,'checkpoint'),model});
    if(readFileSync(join(root,'.nvmrc'),'utf8')!==pin+'\n' ||
       readFileSync(join(root,'package.json'),'utf8')!==manifest) return 'MUTATED';
    return result.verdict;
  } finally {rmSync(folder,{recursive:true,force:true})}
}
export async function benchmark() {
  const cases=[];
  for(const [name,expected,facts,replies] of builds)
    cases.push(await measure(name,expected,replies,async model=>(await reviewCI(model,facts)).decision));
  for(const [name,expected,facts,replies] of releases)
    cases.push(await measure(name,expected,replies,async model=>(await reviewPackages(model,facts)).decision));
  for(const [name,expected,pin,replies] of repairs)
    cases.push(await measure(name,expected,replies,model=>repairCase(pin,model)));
  return {mode:'controlled responses, real Omega workflow and policy',cases,passed:cases.filter(c=>c.passed).length,total:cases.length};
}
if(import.meta.main) {
  const result=await benchmark();
  console.log(JSON.stringify(result,null,2));
  if(result.passed!==result.total) process.exitCode=1;
}
