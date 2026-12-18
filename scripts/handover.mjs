import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseJournal, summarize } from '../dashboard/data.mjs';
import { reviewHandover } from '../src/crew.mjs';
import { tirionProvider } from '../src/provider.mjs';

const files = process.argv.slice(2);
if (!files.length) files.push('runs/2026-12-18/events.jsonl', 'docs/studio/parallel.jsonl');
for (const file of files) {
  const raw = readFileSync(file, 'utf8');
  const counts = summarize(parseJournal(raw));
  const journal = createHash('sha256').update(raw).digest('hex');
  const review = await reviewHandover(tirionProvider(), counts);
  console.log(JSON.stringify({ time: new Date().toISOString(), journal, counts, ...review }));
  if (['INVALID', 'UNAVAILABLE'].includes(review.advice)) process.exitCode = 2;
}
