import { homedir } from 'node:os';
import { join } from 'node:path';
import { realpathSync, readFileSync } from 'node:fs';
import { prepareRepair, digest } from '../src/repair.mjs';
import { git } from '../src/git.mjs';
import { inspect } from '../src/inspector.mjs';
import { atomicWrite } from '../src/storage.mjs';
import { checkCandidate } from '../src/candidate.mjs';
import { tirionProvider } from '../src/provider.mjs';

function cleanBase(root) {
  if (
    git(['rev-parse', '--show-prefix'], root) ||
    git(['status', '--porcelain', '--untracked-files=normal'], root)
  )
    throw new Error('Use a clean repository root at the base commit');
  return git(['rev-parse', 'HEAD'], root);
}

async function main(args) {
  if (![1, 4, 5].includes(args.length))
    throw new Error('Usage: npm run repair -- <root> [owner/repo branch candidate-sha [pull-request]]');
  const [path, repo, branch, expected, pull] = args;
  const root = realpathSync(path);
  const base = repo ? cleanBase(root) : undefined;
  const { fingerprint } = inspect(root);
  const dir = join(
    homedir(),
    '.nightguard',
    'writer-v1',
    digest(JSON.stringify([root, fingerprint])),
  );
  const model = tirionProvider({ writerHome: process.env.NIGHTGUARD_WRITER_HOME });
  console.log('Output directory', dir);
  const proposal = await prepareRepair({
    root,
    dir,
    model,
    emit: (row) => console.log(JSON.stringify(row)),
  });
  console.log(JSON.stringify(proposal));
  if (!proposal.verified) process.exitCode = 2;
  if (proposal.verdict !== 'PROPOSE') return;
  if (!repo) {
    console.log('Local draft only. Project CI and SonarQube checks are pending.');
    process.exitCode = 2;
    return;
  }
  const receipt = join(dir, 'candidate.json');
  atomicWrite(receipt, JSON.stringify({ ready: false, reason: 'verification pending' }) + '\n');
  const result = await checkCandidate({
    repo,
    branch,
    expected,
    base,
    proposal,
    model,
    project: process.env.NIGHTGUARD_SONAR || repo.replace('/', '_'),
    token: process.env.NIGHTGUARD_GITHUB_TOKEN,
    pullRequest: pull === undefined ? undefined : Number(pull),
  });
  if (cleanBase(root) !== base || inspect(root).fingerprint !== fingerprint)
    throw new Error('Base changed');
  const proof = {
    ...result,
    repo,
    checkedAt: new Date().toISOString(),
    patchHash: proposal.patchHash,
  };
  if (proof.ready) {
    const url = 'https://github.com/' + repo;
    const body = readFileSync(join(dir, 'draft.md'), 'utf8').split('## Before approval')[0];
    proof.pullRequestBody = [
      body.trim(),
      '',
      '## Automated verification',
      '',
      '- [Candidate](' + url + '/commit/' + expected + ') based on ' + base,
      '- [Passing CI](' + url + '/actions/runs/' + proof.ciRun + ')',
      '- SonarQube passed on ' + proof.gate.analyzed + ' in ' + (proof.gate.analysisId ? 'analysis ' + proof.gate.analysisId : 'pull request ' + pull + ' at ' + proof.gate.analysisDate),
      '- Patch SHA-256 ' + proof.patchHash,
      '',
      'Confirm that the branch still points to this commit before human approval.',
    ].join('\n');
  }
  atomicWrite(receipt, JSON.stringify(proof, null, 2) + '\n');
  console.log(JSON.stringify(proof));
  if (!proof.ready) process.exitCode = 2;
}
main(process.argv.slice(2)).catch((error) => {
  console.error('Repair stopped.', error.message);
  process.exitCode = 1;
});
