import { latest, mainHead } from '../src/github.mjs';
import { inspectGate, validProject } from '../src/sonar.mjs';

export async function verifyMain({ repo, project, get, token, expected }) {
  if (!validProject(project)) throw new TypeError('Invalid project key');
  const { sha, ci } = await latest(repo, get, token);
  const gate = await inspectGate(project, sha, get);
  const finalSha = await mainHead(repo, get, token);
  const stable = finalSha === sha && (!expected || expected === sha);
  const ready = stable && ci === 'success' && gate.status === 'PASS';
  return {
    repo, branch: 'main', sha, ci, project,
    dashboard: 'https://sonarcloud.io/project/overview?id=' + encodeURIComponent(project),
    gate, finalSha, stable, ready,
  };
}

if (import.meta.main) {
  const repo = process.env.GITHUB_REPOSITORY || 'upendra512/NightGuard';
  try {
    const result = await verifyMain({
      repo,
      project: process.env.NIGHTGUARD_SONAR || repo.replace('/', '_'),
      token: process.env.NIGHTGUARD_GITHUB_TOKEN,
      expected: process.env.GITHUB_SHA,
    });
    console.log(JSON.stringify({ checkedAt: new Date().toISOString(), ...result }, null, 2));
    if (!result.ready) process.exitCode = 2;
  } catch {
    console.error('Cannot verify main. Check GitHub access and the SonarQube project key.');
    process.exitCode = 1;
  }
}
