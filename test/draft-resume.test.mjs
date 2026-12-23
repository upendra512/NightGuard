import test from 'node:test';
import assert from 'node:assert/strict';
import { resumeDraftPublication } from '../src/draft-resume.mjs';

export const plan = { repo:'owned/repo',baseBranch:'main',baseSha:'a'.repeat(40),
  branch:'repair/approved',files:[{path:'one.js',sha256:'a'.repeat(64),mode:'100644'}],
  title:'Validated fix',body:'Draft only',proof:{verified:true} };
const tree='b'.repeat(40),head='c'.repeat(40);
function adapter(state={}) {
  const calls=[];
  const record=name=>calls.push(name);
  const remote={branch:null,prs:[],base:plan.baseSha,...state};
  return {remote,calls,transport:{
    async readBase(){return {sha:remote.base,tree:'d'.repeat(40)}},
    async readBranch(){return remote.branch},
    async createBranch(){record('branch');assert.equal(remote.branch,null);remote.branch=plan.baseSha},
    async createTree(){record('tree');return tree},
    async createCommit(){record('commit');return head},
    async readCandidate(){return {parent:plan.baseSha,tree,files:plan.files,...remote.candidate}},
    async advanceBranch(repo,branch,prior,next,force){record('advance');assert.equal(prior,remote.branch);assert.equal(force,false);remote.branch=next},
    async findDrafts(){return remote.prs},
    async openDraft(){record('draft');const pr={draft:true,headSha:head,baseSha:plan.baseSha,number:23};remote.prs.push(pr);return pr},
  }};
}
test('new draft and restart return same PR without repeating remote mutations',async()=>{
  const {transport,calls,remote}=adapter();
  const first=await resumeDraftPublication({plan,transport});
  const second=await resumeDraftPublication({plan,transport});
  assert.deepEqual(first,second);assert.equal(remote.prs.length,1);
  assert.deepEqual(calls,['branch','tree','commit','advance','draft']);
});
test('resume after branch creation and after advancing ref',async()=>{
  for(const [branch,expected] of [[plan.baseSha,['tree','commit','advance','draft']],[head,['draft']]]){
    const {transport,calls}=adapter({branch});
    assert.equal((await resumeDraftPublication({plan,transport})).headSha,head);
    assert.deepEqual(calls,expected);
  }
});
test('foreign candidate, ambiguous PR, moved base and non-draft all fail closed',async()=>{
  const bad=[
    {branch:head,candidate:{parent:'e'.repeat(40)}},
    {branch:head,candidate:{files:[{...plan.files[0],mode:'100755'}]}},
    {branch:head,candidate:{files:[]}},
    {branch:head,prs:[{},{}]},
    {base:'e'.repeat(40)},
    {branch:head,prs:[{draft:false,number:1,headSha:head,baseSha:plan.baseSha}]},
    {branch:head,prs:[{draft:true,number:1,headSha:'e'.repeat(40),baseSha:plan.baseSha}]},
  ];
  for(const state of bad){
    const {transport,calls}=adapter(state);
    await assert.rejects(resumeDraftPublication({plan,transport}));
    assert.deepEqual(calls,[]);
  }
});
test('remote read error is not mistaken for missing branch',async()=>{
  const {transport,calls}=adapter();transport.readBranch=async()=>{throw Error('network')};
  await assert.rejects(resumeDraftPublication({plan,transport}),/network/);
  assert.deepEqual(calls,[]);
});
test('bad new commit or moved ref never opens a PR',async()=>{
  const bad=adapter({candidate:{tree:'e'.repeat(40)}});
  await assert.rejects(resumeDraftPublication({plan,transport:bad.transport}));
  assert.deepEqual(bad.calls,['branch','tree','commit']);
  const moved=adapter({branch:head});
  let n=0;moved.transport.readBranch=async()=>++n===1?head:'e'.repeat(40);
  await assert.rejects(resumeDraftPublication({plan,transport:moved.transport}),/Repair branch moved/);
  assert.deepEqual(moved.calls,[]);
});
