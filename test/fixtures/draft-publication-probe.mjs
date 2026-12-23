import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const worker=fileURLToPath(new URL('./draft-publication-worker.mjs',import.meta.url));
const runs=[];
for(const stopAt of ['branch','advance','draft']){
  const dir=mkdtempSync(join(tmpdir(),'nightguard-draft-probe-'));
  try {
    const remote=join(dir,'remote.json');
    writeFileSync(remote,JSON.stringify({branch:null,prs:[],writes:[]}));
    const execute=stage=>spawnSync(process.execPath,[worker,dir,stage],{timeout:30000,encoding:'utf8',env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
    const first=execute(stopAt);
    const prior=JSON.parse(readFileSync(remote,'utf8'));
    const next=execute('resume');
    const final=JSON.parse(readFileSync(remote,'utf8'));
    // A completed mutation must never repeat. GitHub is not contacted.
    const pass=first.signal==='SIGKILL'&&prior.writes.at(-1)===stopAt&&next.status===0&&
      final.prs.length===1&&final.writes.join(',')==='branch,tree,commit,advance,draft';
    runs.push({stopAt,killed:first.signal==='SIGKILL',before:prior.writes,after:final.writes,
      exit:next.status,prCount:final.prs.length,pass});
  }finally {rmSync(dir,{recursive:true,force:true});}
}
console.log(JSON.stringify(runs));
