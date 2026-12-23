// Controlled provider in a real child process; never masquerades as live inference.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exercise, repairReal } from '../../src/real-repair.mjs';
const dir=process.argv[2];
const stop=process.argv[3]==='stop';
const record=label=>appendFileSync(join(dir,'calls.log'),label+'\n',{flush:true});
const source=readFileSync(new URL('../../examples/real-repair/moving-average.py',import.meta.url),'utf8');
const model={id:'controlled-restart',supports:['text'],async generate({messages}){
  const prompt=messages.at(-1).content;
  if(prompt.startsWith('The script accepts')){record('triage');return {content:'UPGRADE'};}
  if(prompt.startsWith('Write one Python guard')){record('writer');return {content:'if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")'};}
  record('review');return {content:'KEEP'};
}};
const result=await repairReal({dir,source,model,check:s=>{record('check');return exercise(s);},emit:row=>{
  if(stop&&row.stage==='after')process.kill(process.pid,'SIGKILL');
}});
console.log(result.verdict);
