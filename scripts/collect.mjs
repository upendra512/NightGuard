import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { audit } from '../src/evidence.mjs';
import { summary } from '../src/summary.mjs';

const [input, out] = process.argv.slice(2);
const series = {};
for (const mode of ['ci', 'packages', 'full']) {
  const path = join(input, 'observations-' + mode, 'events.jsonl');
  series[mode] = readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
}
const { observations, ...timing } = audit(series, process.env.GITHUB_SHA);
const events = Object.values(series)
  .flat()
  .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'events.jsonl'), events.map((r) => JSON.stringify(r)).join('\n') + '\n');
writeFileSync(join(out, 'timing.json'), JSON.stringify(timing, null, 2) + '\n');
const note = [
  '## Watcher timing',
  '',
  'Longest continuous window of ' +
    Math.floor(timing.longestMs / 60000) +
    ' minutes. Overlapping jobs count once.',
  'The largest interval between completed observations within a job, including its boundaries, was ' +
    Math.ceil(timing.largestGapMs / 60000) +
    ' minutes.',
  'Timing check ' +
    (timing.complete ? 'passed.' : 'requires review.') +
    ' Check CI and SonarQube separately.',
  '',
].join('\n');
writeFileSync(join(out, 'morning.md'), summary(observations) + '\n' + note);
console.log(JSON.stringify(timing));
if (!timing.complete) process.exitCode = 1;
