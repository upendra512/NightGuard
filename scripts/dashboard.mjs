import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseJournal } from '../dashboard/data.mjs';
import { guardOptions } from '../src/real-repair.mjs';
import { auditIncidentJournal } from '../src/incident.mjs';
import { pilotTargets } from './incident.mjs';
import { auditReleaseProof } from '../src/release-proof.mjs';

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
const triageRows=events('runs/incident-triage-2026-12-23/events.jsonl');
const releaseProof=JSON.parse(read('runs/release-proof-2026-12-23/receipts.json'));
auditReleaseProof(releaseProof.positive.receipt);
auditReleaseProof(releaseProof.negative.receipt);
const data = {
  releaseProof,
  triage: {rows:triageRows,summary:auditIncidentJournal(triageRows,pilotTargets),
    run:JSON.parse(read('runs/incident-triage-2026-12-23/sources.json')).run},
  shifts: [
    journal(
      'runs/2026-12-18/events.jsonl',
      'First shift',
      'Complete · 6h 22m 32s · no gaps',
      50145520929,
    ),
    journal(
      'runs/2026-12-19-50315216246/events.jsonl',
      'Second shift',
      'Complete · 6h 22m 14s · no gaps',
      50315216246,
    ),
  ],
  followup: journal(
    'runs/smoke-2026-12-21-50869531626/events.jsonl',
    'Final merged-main smoke',
    'Short validation · not an overnight shift',
    50869531626,
  ),
  failed: events('docs/studio/failed.jsonl'),
  blocked: events('docs/studio/blocked.jsonl'),
  drill: events('docs/studio/writer.jsonl'),
  repeat: events('docs/studio/repeat.jsonl'),
  arena: { matrix:JSON.parse(read('runs/repair-arena-2026-12-23-local/matrix.json')), guards:guardOptions,
    live:events('runs/repair-arena-2026-12-23-live/events.jsonl'),
    run:JSON.parse(read('runs/repair-arena-2026-12-23-live/sources.json')).run },
  qualifiedSmoke: journal('runs/final-main-smoke-2026-12-23/events.jsonl',
    'December 23 qualified baseline', 'Short exact-main validation · initial REVIEW reconciled to KEEP', 51269223985),
  checkpointRepairs:[
    {title:'First checkpoint repair',run:51267067581,raw:read('runs/checkpoint-repair-2026-12-23-first/events.jsonl')},
    {title:'Second checkpoint repair',run:51267710895,raw:read('runs/checkpoint-repair-2026-12-23-second/events.jsonl')},
  ],
  checkpointProof:JSON.parse(read('runs/checkpoint-repair-2026-12-23-operator/probe.json')),
  realRepairs: [{
    title:'First live source repair',
    run:51114295403,
    format:'full',
    raw:read('runs/real-repair-2026-12-22/attempt1.jsonl'),
  }, {
    title:'Second live source repair',
    run:51115580338,
    format:'compact',
    raw:read('runs/real-repair-2026-12-22-followup/attempt2.jsonl'),
  }, {
    title:'Third live source repair',
    run:51116553463,
    format:'compact',
    raw:read('runs/real-repair-2026-12-22-third/attempt3.jsonl'),
  }, {
    title:'Fourth live source repair (separate reviewer)',
    run:51117942424,
    format:'compact',
    raw:read('runs/real-repair-2026-12-22-fourth/attempt4.jsonl'),
  }, {
    title:'Fifth live source repair (reviewer dissent)',
    run:51264886953,
    format:'compact',
    raw:read('runs/real-repair-2026-12-23-fifth/attempt5.jsonl'),
  }],
};
// Hash exactly the bytes the browser parses, including the bundled journal.
// The input template on its own denies every script and stylesheet.
function source(path) {
  return read(path).replaceAll(/\r\n?/g, '\n');
}
function allow(content) {
  return "'sha256-" + createHash('sha256').update(content).digest('base64') + "'";
}
const script = [
  "'use strict';",
  'const data=' + JSON.stringify(data).replaceAll('<', '\\u003c') + ';',
  source('dashboard/data.mjs').replace(/^export /gm, ''),
  source('dashboard/view.js'),
].join('\n');
const style = source('dashboard/style.css');
const page = source('dashboard/template.html')
  .replace(
    "default-src 'none';",
    "default-src 'none'; script-src " + allow(script) + '; style-src ' + allow(style) + ';',
  )
  .replace('/*STYLE*/', () => style)
  .replace('/*SCRIPT*/', () => script);
process.stdout.write(page);
