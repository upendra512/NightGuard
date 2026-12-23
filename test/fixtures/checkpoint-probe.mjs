// Exercise exact code in two independent OS processes. The first dies after the
// regression and candidate test receipts have been atomically written.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const worker=fileURLToPath(new URL('./checkpoint-worker.mjs',import.meta.url));
const dir=mkdtempSync(join(tmpdir(),'nightguard-checkpoint-probe-'));
try{
  const execute=mode=>spawnSync(process.execPath,[worker,dir,mode],{encoding:'utf8',timeout:30000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  const read=()=>readFileSync(join(dir,'calls.log'),'utf8').trim().split('\n');
  const first=execute('stop');
  const firstCalls=read();
  const receipts=existsSync(join(dir,'before.json'))&&existsSync(join(dir,'after-1.json'));
  const second=execute('resume');
  const calls=read();
  const report={killed:first.signal==='SIGKILL',receipts,firstChecks:firstCalls.filter(x=>x==='check').length,
    totalChecks:calls.filter(x=>x==='check').length,modelCalls:calls.filter(x=>x!=='check').length,
    resumed:second.status===0&&second.stdout.trim()==='DRAFT',memory:JSON.parse(readFileSync(join(dir,'memory-recall.json'))).recalled===true};
  console.log(JSON.stringify(report));
  if(!report.killed||!report.receipts||report.firstChecks!==2||report.totalChecks!==2||report.modelCalls!==3||!report.resumed||!report.memory)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
