import assert from 'node:assert/strict';
import { auditCompactReceipt } from './real-receipt.mjs';
import { guardOptions, TARGET } from './real-repair.mjs';
import { digest } from './repair.mjs';

const testHash='e2de13eaf0c5483582ce59e200369a721b390a7426239a6040efff6d5218eb5d';
const branch='nightguard-repair/nonpositive-moving-average';

// A transport receives an exact, replay-verified write plan, never an LLM
// instruction, credentials, repository selector or free-form shell command.
export function prepareForkDraft({ rows, source, tests, runId }) {
  assert.ok(runId===undefined || (Number.isSafeInteger(runId) && runId>0),'Invalid evidence run');
  assert.equal(digest(tests),testHash,'Regression test bytes differ');
  const proof=auditCompactReceipt(rows,source,guardOptions);
  return {
    repo:TARGET.repo,baseBranch:'master',baseSha:TARGET.base,branch,draft:true,
    files:[
      {path:TARGET.path,mode:'100755',content:proof.candidate,sha256:proof.candidateHash},
      {path:'_contrib/stats/test_moving_average.py',mode:'100644',content:tests,sha256:testHash},
    ],
    title:'Validate positive moving-average window and field arguments',
    body:'NightGuard reproduced four invalid-argument failures on the pinned source. '
      +'Tirion supplied a bounded one-line guard; all eight regression/control cases passed '
      +'and the separate Omega/Tirion reviewer approved local evidence. This is a draft '
      +'for the authorized fork only, not an upstream submission or merge authorization. '
      +'External CI and SonarQube remain unverified.'
      +(runId?'\n\nSource evidence: https://github.com/upendra512/NightGuard/actions/runs/'+runId:''),
    proof:{before:proof.before,after:proof.after,review:proof.review,memoryRecalled:proof.memoryRecalled,
      journalHash:digest(rows.map(r=>JSON.stringify(r)).join('\n')+'\n'), candidateHash:proof.candidateHash},
  };
}

// The transport intentionally has no merge, repository creation, settings,
// force-push or grant operation. It is supplied by the repository owner.
// Verify each remote write rather than assume tool success. A failed operation
// leaves an inspectable branch and never advances the default branch.
export async function publishForkDraft({ rows, source, tests, runId, transport }) {
  const plan=prepareForkDraft({rows,source,tests,runId});
  const base=await transport.readBase(plan.repo,plan.baseBranch);
  assert.equal(base.sha,plan.baseSha,'Target base moved');
  assert.match(base.tree,/^[0-9a-f]{40}$/);
  await transport.createBranch(plan.repo,plan.branch,plan.baseSha);
  const tree=await transport.createTree(plan.repo,base.tree,plan.files);
  assert.match(tree,/^[0-9a-f]{40}$/);
  const commit=await transport.createCommit(plan.repo,plan.baseSha,tree,plan.title);
  assert.match(commit,/^[0-9a-f]{40}$/);
  await transport.advanceBranch(plan.repo,plan.branch,plan.baseSha,commit,false);
  const candidate=await transport.readCandidate(plan.repo,commit);
  assert.equal(candidate.parent,plan.baseSha);
  assert.equal(candidate.tree,tree);
  assert.equal(candidate.files.length,plan.files.length);
  for(const expected of plan.files) {
    const actual=candidate.files.find(f=>f.path===expected.path);
    assert.equal(actual?.sha256,expected.sha256);
    assert.equal(actual?.mode,expected.mode);
  }
  assert.equal((await transport.readBase(plan.repo,plan.baseBranch)).sha,plan.baseSha,'Target base moved');
  const pr=await transport.openDraft(plan.repo,plan.baseBranch,plan.branch,plan.title,plan.body);
  assert.equal(pr.draft,true);
  assert.equal(pr.headSha,commit);
  assert.equal(pr.baseSha,plan.baseSha);
  assert.ok(Number.isSafeInteger(pr.number)&&pr.number>0);
  return {repo:plan.repo,branch:plan.branch,baseSha:plan.baseSha,headSha:commit,
    pr:pr.number,draft:true,externalGate:'UNVERIFIED',proof:plan.proof};
}
