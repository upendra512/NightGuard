import { readFileSync } from 'node:fs';
import { summary } from '../src/summary.mjs';

const path = process.argv[2];
if (!path) {
  console.error('Usage: node scripts/brief.mjs runs/2026-12-18/events.jsonl');
  process.exitCode = 1;
} else {
  const rows = readFileSync(path, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((row) => row.event === 'observation');
  if (!rows.length) throw new Error('No observations in this journal');
  process.stdout.write(summary(rows));
}
