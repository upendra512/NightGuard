import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseJournal } from '../dashboard/data.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const events = (path) =>
  read(path)
    .trim()
    .split('\n')
    .map((row) => JSON.parse(row));
function journal(path, title, scope, run) {
  const raw = read(path);
  parseJournal(raw);
  const hash = createHash('sha256').update(raw).digest('hex');
  const review = events('docs/studio/handover.jsonl').find((row) => row.journal === hash);
  return { title, scope, run, raw, hash, review };
}
const data = {
  shifts: [
    journal(
      'runs/2026-12-18/events.jsonl',
      'First shift',
      'Complete · 6h 22m 32s · no gaps',
      50145520929,
    ),
    journal(
      'docs/studio/parallel.jsonl',
      'Second shift',
      'Partial · builds and releases only',
      50315216246,
    ),
  ],
  failed: events('docs/studio/failed.jsonl'),
  blocked: events('docs/studio/blocked.jsonl'),
  drill: events('docs/studio/writer.jsonl'),
  repeat: events('docs/studio/repeat.jsonl'),
};
const script =
  read('dashboard/data.mjs').replace(/^export /gm, '') + '\n' + read('dashboard/view.js');
const page = read('dashboard/template.html')
  .replace('/*STYLE*/', () => read('dashboard/style.css'))
  .replace('/*SCRIPT*/', () => script)
  .replace('/*DATA*/', () => JSON.stringify(data).replaceAll('<', '\\u003c'));
process.stdout.write(page);
