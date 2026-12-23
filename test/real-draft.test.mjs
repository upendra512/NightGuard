import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repairReal } from '../src/real-repair.mjs';
import { publicEvent } from '../scripts/real-repair.mjs';
import { prepareForkDraft,publishForkDraft } from '../src/real-draft.mjs';
const read=name=>readFileSync(new URL('../examples/real-repair/'+name,import.meta.url),'utf8');
const source=read('moving-average.py'), tests=read('test_moving_average.py');
const correct='if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
async function evidence(t) {
  const dir=mkdtempSync(join(tmpdir(),'real-draft-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const replies=['UPGRADE',correct,'KEEP'];
  const rows=[];
  const result=await repairReal({source,dir,model:{id:'mock-draft',supports:['text'],async generate(){return {content:replies.shift()}}},emit:r=>rows.push(publicEvent(r))});
  rows.push(publicEvent({stage:'decision',result}));
  return rows;
}
test('draft transport binds exact repo, parent, content and reviewer approval',async t=>{
  const rows=await evidence(t);
  const plan=prepareForkDraft({rows,source,tests});
  assert.match(prepareForkDraft({rows,source,tests,runId:123}).body,/actions\/runs\/123/);
  assert.throws(()=>prepareForkDraft({rows,source,tests,runId:-1}));
  const base={sha:plan.baseSha,tree:'a'.repeat(40)};
  const tree='b'.repeat(40),head='c'.repeat(40);
  function adapter(overrides={}) {
    const calls=[],remote={head:null,prs:[]};
    const transport={
      async readBase(repo,branch){assert.equal(repo,plan.repo);assert.equal(branch,'master');return base},
      async readBranch(repo,branch){assert.equal(repo,plan.repo);assert.equal(branch,plan.branch);return remote.head},
      async createBranch(...args){calls.push('branch');assert.deepEqual(args,[plan.repo,plan.branch,plan.baseSha]);remote.head=plan.baseSha},
      async createTree(repo,prior,files){calls.push('tree');assert.equal(prior,base.tree);assert.deepEqual(files,plan.files);return tree},
      async createCommit(repo,parent,actual){calls.push('commit');assert.equal(parent,plan.baseSha);assert.equal(actual,tree);return head},
      async advanceBranch(...args){calls.push('advance');assert.deepEqual(args,[plan.repo,plan.branch,plan.baseSha,head,false]);remote.head=head},
      async readCandidate(){return {parent:plan.baseSha,tree,files:plan.files}},
      async findDrafts(){return remote.prs},
      async openDraft(repo,baseBranch,branch){
        calls.push('draft');assert.equal(repo,plan.repo);assert.equal(baseBranch,'master');assert.equal(branch,plan.branch);
        const pr={draft:true,headSha:head,baseSha:plan.baseSha,number:1};remote.prs.push(pr);return pr;
      },
      ...overrides,
    };
    return {transport,calls};
  }
  const {transport,calls}=adapter();
  const actual=await publishForkDraft({rows,source,tests,transport});
  assert.equal(actual.draft,true);assert.equal(actual.externalGate,'UNVERIFIED');
  assert.deepEqual(await publishForkDraft({rows,source,tests,transport}),actual);
  assert.deepEqual(calls,['branch','tree','commit','advance','draft']);
  for(const overrides of [
    {readBase:async()=>({...base,sha:head})},
    {readCandidate:async()=>({parent:head,tree,files:plan.files})},
    {readCandidate:async()=>({parent:plan.baseSha,tree,files:plan.files.map(f=>({...f,mode:'100644'}))})},
    {openDraft:async()=>({draft:false,headSha:head,baseSha:plan.baseSha,number:1})},
  ]) await assert.rejects(publishForkDraft({rows,source,tests,transport:adapter(overrides).transport}));
  assert.throws(()=>prepareForkDraft({rows,source,tests:tests+'\n'}),/Regression test bytes/);
  const hold=structuredClone(rows);hold.at(-1).draft=false;
  assert.throws(()=>prepareForkDraft({rows:hold,source,tests}));
});
