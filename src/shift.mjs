import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { monitor } from './monitor.mjs';
import { tirionProvider } from './provider.mjs';
import manifest from '../package.json' with { type: 'json' };

async function main() {
  const [mode = 'full', minutes = '370', interval = '10', folder] = process.argv.slice(2);
  if (
    !['ci', 'packages', 'full'].includes(mode) ||
    ![minutes, interval].every((s) => /^[1-9]\d{0,3}$/.test(s))
  ) {
    throw new Error('Expected ci, packages or full and positive minutes');
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const repo = process.env.GITHUB_REPOSITORY || 'upendra512/NightGuard';
  const revision = git('rev-parse', 'HEAD');
  if (
    git('status', '--porcelain', '--untracked-files=no') ||
    (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== revision)
  )
    throw new Error('Expected a clean checkout');
  const home = join(homedir(), '.nightguard');
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const out = folder || join(home, 'shift-' + randomUUID());
  console.log('Report directory', out);
  const result = await monitor({
    mode,
    repo,
    revision,
    root: process.cwd(),
    state: join(home, 'pins', revision),
    out,
    dependencies: manifest.dependencies,
    model: tirionProvider(),
    project: process.env.NIGHTGUARD_SONAR || repo.replace('/', '_'),
    token: process.env.NIGHTGUARD_GITHUB_TOKEN,
    durationMs: Number(minutes) * 60000,
    intervalMs: Number(interval) * 60000,
    emit: (record) => console.log(JSON.stringify(record)),
  });
  if (result.successes === 0) process.exitCode = 1;
}
main().catch(() => {
  console.error('Shift stopped. Check the Git checkout, arguments and output path.');
  process.exitCode = 1;
});
