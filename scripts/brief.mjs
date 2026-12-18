import { readFileSync } from 'node:fs';
import { summary } from '../src/summary.mjs';

// The archived shift has a fixed location. Read other journals through stdin
// so a generated CLI argument cannot direct the process to an arbitrary file.
const archive = 'runs/2026-12-18/events.jsonl';
const input = process.argv[2];
if (input !== archive && input !== '-') {
  console.error(
    'Usage: node scripts/brief.mjs runs/2026-12-18/events.jsonl or node scripts/brief.mjs - < events.jsonl',
  );
  process.exitCode = 1;
} else {
  const source = input === '-' ? 0 : new URL('../runs/2026-12-18/events.jsonl', import.meta.url);
  const rows = readFileSync(source, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((row) => row.event === 'observation');
  if (!rows.length) throw new Error('No observations in this journal');
  process.stdout.write(summary(rows));
}
