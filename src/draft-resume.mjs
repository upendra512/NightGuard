import assert from 'node:assert/strict';

const revision = /^[0-9a-f]{40}$/;

async function verifyCandidate(transport, plan, head, tree) {
  assert.match(head, revision);
  const candidate = await transport.readCandidate(plan.repo, head);
  assert.equal(candidate.parent, plan.baseSha);
  assert.match(candidate.tree, revision);
  if (tree !== undefined) assert.equal(candidate.tree, tree);
  assert.equal(candidate.files.length, plan.files.length);
  for (const expected of plan.files) {
    const actual = candidate.files.find(file => file.path === expected.path);
    assert.equal(actual?.sha256, expected.sha256);
    assert.equal(actual?.mode, expected.mode);
  }
}

async function verifyBase(transport, plan) {
  const base = await transport.readBase(plan.repo, plan.baseBranch);
  assert.equal(base.sha, plan.baseSha, 'Target base moved');
  assert.match(base.tree, revision);
  return base;
}

function verifyDraft(pr, plan, head) {
  assert.equal(pr.draft, true);
  assert.equal(pr.headSha, head);
  assert.equal(pr.baseSha, plan.baseSha);
  assert.ok(Number.isSafeInteger(pr.number) && pr.number > 0);
}

// The adapter is owner-authorized and must distinguish a missing exact ref
// (null) from an API failure (throw). readCandidate must report the complete
// diff against its single parent, including file modes. findDrafts must return
// ALL open PRs for the exact base/head branches in this repository, not a page.
// No model text participates in the remote write plan.
export async function resumeDraftPublication({ plan, transport }) {
  const base = await verifyBase(transport, plan);
  let head = await transport.readBranch(plan.repo, plan.branch);
  if (head === null) {
    await transport.createBranch(plan.repo, plan.branch, plan.baseSha);
    head = await transport.readBranch(plan.repo, plan.branch);
    assert.equal(head, plan.baseSha, 'New branch moved');
  }
  if (head === plan.baseSha) {
    const tree = await transport.createTree(plan.repo, base.tree, plan.files);
    assert.match(tree, revision);
    const commit = await transport.createCommit(plan.repo, plan.baseSha, tree, plan.title);
    await verifyCandidate(transport, plan, commit, tree);
    await transport.advanceBranch(plan.repo, plan.branch, plan.baseSha, commit, false);
    head = commit;
  } else {
    // Reuse only an exact verified one-parent repair, never a foreign branch.
    await verifyCandidate(transport, plan, head);
  }

  await verifyBase(transport, plan);
  assert.equal(await transport.readBranch(plan.repo, plan.branch), head, 'Repair branch moved');
  const existing = await transport.findDrafts(plan.repo, plan.baseBranch, plan.branch);
  assert.ok(Array.isArray(existing) && existing.length <= 1, 'Ambiguous existing pull requests');
  const pr = existing.length === 1
    ? existing[0]
    : await transport.openDraft(plan.repo, plan.baseBranch, plan.branch, plan.title, plan.body);
  verifyDraft(pr, plan, head);
  return { repo: plan.repo, branch: plan.branch, baseSha: plan.baseSha, headSha: head,
    pr: pr.number, draft: true, externalGate: 'UNVERIFIED', proof: plan.proof };
}
