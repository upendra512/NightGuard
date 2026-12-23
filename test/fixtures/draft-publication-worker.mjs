// Local persistent fake GitHub adapter for crash injection. Never calls GitHub.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publishForkDraft } from '../../src/real-draft.mjs';
import { applyGuard, exercise, guardOptions, TARGET } from '../../src/real-repair.mjs';
const [dir,stopAt]=process.argv.slice(2);
const read=name=>readFileSync(new URL('../../examples/real-repair/'+name,import.meta.url),'utf8');
const source=read('moving-average.py'),tests=read('test_moving_average.py');
const guard='if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
const check=(stage,input,attempt)=>{const rows=exercise(input);return {
  stage,...(attempt?{attempt}:{}),passing:rows.map(r=>r.pass),exits:rows.map(r=>r.status)}};
const rows=[check('before',source),{stage:'diagnosis',code:0},
  {stage:'writer',attempt:1,guardCode:guardOptions.indexOf(guard)},
  check('after',applyGuard(source,guard),1),{stage:'review',attempt:1,code:0},
  {stage:'memory',recalled:true},{stage:'decision',draft:true,attempt:1}];
const path=join(dir,'remote.json');
const readState=()=>JSON.parse(readFileSync(path,'utf8'));
const tree='b'.repeat(40),head='c'.repeat(40);
function change(name,operation){
  const state=readState();
  const result=operation(state);state.writes.push(name);
  writeFileSync(path,JSON.stringify(state),{flush:true});
  if(stopAt===name)process.kill(process.pid,'SIGKILL');
  return result;
}
const transport={
  async readBase(){return {sha:TARGET.base,tree:'d'.repeat(40)}},
  async readBranch(){return readState().branch},
  async createBranch(){change('branch',state=>{assert.equal(state.branch,null,'Branch already exists');state.branch=TARGET.base})},
  async createTree(repo,base,files){return change('tree',state=>{state.files=files;return tree})},
  async createCommit(){return change('commit',()=>head)},
  async advanceBranch(repo,branch,prior,next,force){change('advance',state=>{assert.equal(state.branch,prior);assert.equal(force,false);state.branch=next})},
  async readCandidate(){return {parent:TARGET.base,tree,files:readState().files}},
  async findDrafts(){return readState().prs},
  async openDraft(){return change('draft',state=>{const pr={draft:true,headSha:head,baseSha:TARGET.base,number:1};state.prs.push(pr);return pr})},
};
try {
  const result=await publishForkDraft({rows,source,tests,transport});
  console.log(JSON.stringify({result:result.pr,head:result.headSha,draft:result.draft}));
}catch(error) {
  console.log(JSON.stringify({error: error.message}));process.exitCode=2;
}
