import { readFileSync, statSync } from 'node:fs';
import { investigatePortfolio } from '../src/portfolio.mjs';
import { tirionProvider } from '../src/provider.mjs';

if (import.meta.main) {
  try {
    const [path, ...extra] = process.argv.slice(2);
    if (!path || extra.length || statSync(path).size > 16384) throw new Error('Invalid configuration');
    const targets = JSON.parse(readFileSync(path, 'utf8'));
    const result = await investigatePortfolio({ targets, model: tirionProvider(), token: process.env.NIGHTGUARD_GITHUB_TOKEN });
    console.log(JSON.stringify(result, null, 2));
    if (result.kept !== result.reviewed) process.exitCode = 2;
  } catch {
    console.error('Portfolio stopped: check the explicit public repository configuration.');
    process.exitCode = 1;
  }
}
