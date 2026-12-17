import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { run } from './run.mjs';
import { tirionProvider } from './provider.mjs';
import { inspect } from './inspector.mjs';

async function main(args) {
  if (args.length !== 1 || args[0] === '--help') {
    console.log('Usage: npm start -- ./path-to-repository');
    if (args.length !== 1) process.exitCode = 2;
    return;
  }
  const root = realpathSync(args[0]);
  const { fingerprint, file, current, minimum } = inspect(root);
  const id = createHash('sha256')
    .update(JSON.stringify(['pin-workflow-v3', root, fingerprint]))
    .digest('hex');
  const dir = join(homedir(), '.nightguard', id);
  console.log(`Checking ${file} at ${current} against Node >=${minimum}`);
  console.log(`Run directory: ${dir}`);
  const result = await run({ root, dir, model: tirionProvider() });
  console.log(`${result.verdict} · ${join(dir, 'morning.md')}`);
  if (!result.verified) process.exitCode = 2;
}

main(process.argv.slice(2)).catch((error) => {
  console.error('NightGuard stopped.', error.message);
  process.exitCode = 1;
});
