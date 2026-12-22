import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tirionProvider } from '../src/provider.mjs';
import { proposePinFormat } from '../src/format-repair.mjs';
import { investigatePortfolio } from '../src/portfolio.mjs';

export async function runPilot({model=tirionProvider(),get=fetch,token,emit=()=>{}}={}) {
  const start=performance.now();
  const root = mkdtempSync(join(tmpdir(),'ng-live-format-'));
  try {
    writeFileSync(join(root,'.nvmrc'),'22.18.0');
    writeFileSync(join(root,'package.json'),JSON.stringify({engines:{node:'>=22.18.0'}}));
    const format = await proposePinFormat({root,model});
    emit({event:'format-receipt',result:format,elapsedMs:Math.round(performance.now()-start)});
    if(readFileSync(join(root,'.nvmrc'),'utf8')!=='22.18.0')throw Error('Fixture mutated');
    // Verify policy boundaries against real files without spending model calls.
    writeFileSync(join(root,'.nvmrc'),'20.12.2\r\n');
    const unsafe=await proposePinFormat({root,model});
    writeFileSync(join(root,'.nvmrc'),'22.18.0');
    writeFileSync(join(root,'.node-version'),'22.18.0\n');
    let ambiguousBlocked=false;
    try { await proposePinFormat({root,model}); } catch { ambiguousBlocked=true; }
    const guards={belowMinimum:unsafe.verdict==='REVIEW' && !unsafe.patch && unsafe.advice===undefined,
      ambiguousBlocked, unchanged:readFileSync(join(root,'.nvmrc'),'utf8')==='22.18.0'};
    emit({event:'guard-receipt',result:guards,elapsedMs:Math.round(performance.now()-start)});
    const targets = JSON.parse(readFileSync(new URL('../examples/portfolio.json',import.meta.url),'utf8'));
    const portfolio = await investigatePortfolio({targets,model,get,token});
    emit({event:'portfolio-receipt',result:portfolio,elapsedMs:Math.round(performance.now()-start)});
    const passed=format.verdict==='PROPOSE' && Object.values(guards).every(Boolean) && portfolio.rows.length===2 &&
      portfolio.rows[1].decision==='REVIEW' && portfolio.rows[1].stable===true &&
      portfolio.rows[0].decision==='KEEP';
    return {format,guards,portfolio,passed,elapsedMs:Math.round(performance.now()-start)};
  } finally {rmSync(root,{recursive:true,force:true});}
}
if(import.meta.main) {
  const result=await runPilot({token:process.env.NIGHTGUARD_GITHUB_TOKEN,emit:row=>console.log(JSON.stringify(row))});
  if(!result.passed)process.exitCode=2;
}
