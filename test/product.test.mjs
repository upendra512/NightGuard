import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { runInContext } from 'node:vm';
import { JSDOM } from 'jsdom';

const shift = 'runs/2026-12-19-50315216246/';
const read = (path) => readFileSync(path, 'utf8');
const original = read(shift + 'events.jsonl');

test('the collector reproduces the second shift byte for byte', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'nightguard-collect-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const rows = original.trim().split('\n').map((line) => JSON.parse(line));
  for (const mode of ['ci', 'packages', 'full']) {
    const folder = join(dir, 'observations-' + mode);
    mkdirSync(folder);
    writeFileSync(join(folder, 'events.jsonl'), rows.filter((row) => row.mode === mode).map((row) => JSON.stringify(row)).join('\n') + '\n');
  }
  const out = join(dir, 'rebuilt');
  execFileSync(process.execPath, ['scripts/collect.mjs', dir, out], {
    env: { ...process.env, GITHUB_SHA: 'ebc220627003992d89dbb86e719845c3f341e5fd' },
  });
  for (const file of ['events.jsonl', 'timing.json', 'morning.md']) {
    assert.equal(read(join(out, file)), read(shift + file), file);
  }
});

test('historical release reconciliation uses the original lockfile bytes', () => {
  const raw = read('docs/fixtures/shift1-package-lock.json');
  assert.equal(createHash('sha256').update(raw).digest('hex'), '881d027f254d7543b38cec2ae5a94a691b9af3ecf652907160d5ec36a1dc4502');
  const current = JSON.parse(read('package-lock.json'));
  const old = JSON.parse(raw);
  for (const name of ['@future-agi/omega-core', '@future-agi/omega-memory', '@future-agi/omega-sdk']) {
    assert.equal(old.packages[''].dependencies[name], '1.5.0');
    assert.equal(current.packages[''].dependencies[name], '1.9.0');
    assert.equal(current.packages['node_modules/' + name].version, '1.9.0');
  }
  assert.equal(current.packages['node_modules/@future-agi/omega-studio-protocol'].version, '1.9.0');
});

function dashboard(t) {
  const html = execFileSync(process.execPath, ['scripts/dashboard.mjs'], { encoding: 'utf8' });
  const dom = new JSDOM(html, { runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const context = dom.getInternalVMContext();
  const script = dom.window.document.querySelector('script').textContent;
  const source = read('dashboard/view.js').replaceAll(/\r\n?/g, '\n');
  assert.ok(script.endsWith(source));
  runInContext(script.slice(0, -source.length), context);
  const downloads = [];
  const blobs = [];
  dom.window.Blob = Blob;
  dom.window.URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return 'blob:test';
  };
  dom.window.URL.revokeObjectURL = () => {};
  dom.window.HTMLAnchorElement.prototype.click = function () {
    downloads.push(this.download);
  };
  dom.window.setTimeout = (fn) => fn();
  runInContext(source, context, { filename: resolve('dashboard/view.js') });
  const $ = (id) => dom.window.document.getElementById(id);
  return { $, dom, downloads, blobs };
}

test('dashboard interacts with the complete archived journals and preserves raw exports', async (t) => {
  const { $, dom, downloads, blobs } = dashboard(t);
  assert.equal($('summary').querySelectorAll('article').length, 2);
  assert.match($('summary').textContent, /45 build flags cleared/);
  $('summary').querySelectorAll('article button')[1].click();
  assert.equal($('summary').hidden, true);
  assert.equal($('journal').hidden, false);
  assert.equal($('events').children.length, 52);
  $('action').value = 'resolved';
  $('action').onchange();
  assert.equal($('events').children.length, 45);
  assert.match($('details').textContent, /Recorded corroboration/);
  $('watch').value = 'full';
  $('watch').onchange();
  assert.equal($('events').children.length, 34);
  $('events').children[1].click();
  const raw = JSON.parse($('details').querySelector('pre').textContent);
  assert.equal(raw.decision, 'KEEP');
  assert.equal(raw.mode, 'full');
  $('action').value = 'REVIEW';
  $('action').onchange();
  assert.match($('strip').textContent, /No matching/);
  $('download').click();
  assert.equal(downloads[0], 'NightGuard-ebc2206270.jsonl');
  assert.equal(await blobs[0].text(), original);
  $('report').click();
  assert.equal(downloads[1], 'NightGuard-ebc2206270.txt');
  assert.match(await blobs[1].text(), /"observations":52/);
  $('recover').click();
  assert.equal($('replay').hidden, false);
  assert.match($('replay').textContent, /Attempt 1/);
  assert.match($('replay').textContent, /Attempt 4/);
  $('compare').click();
  assert.equal($('summary').hidden, false);
  assert.equal(dom.window.document.querySelectorAll('script').length, 1);
});

test('dashboard import is unverified, replaces prior imports and refuses malformed or oversized data', async (t) => {
  const { $, dom } = dashboard(t);
  const input = $('file');
  const upload = async (file) => {
    Object.defineProperty(input, 'files', { configurable: true, value: file ? [file] : [] });
    await input.onchange({ target: input });
  };
  await upload(null);
  await upload({ size: 5_000_000, text: async () => original });
  assert.equal($('error').hidden, false);
  await upload({ size: 5, text: async () => 'invalid' });
  assert.equal($('error').hidden, false);
  const row = JSON.parse(original.split('\n').find((line) => line.includes('"event":"observation"')));
  row.reason = '<img src=x onerror=alert(1)>';
  row.ok = false;
  const unsafe = JSON.stringify(row) + '\n';
  await upload({ size: unsafe.length, text: async () => unsafe });
  assert.equal($('error').hidden, true);
  assert.equal($('shift').options.length, 3);
  assert.match($('meta').textContent, /Unverified local observations/);
  assert.match($('details').textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(dom.window.document.querySelector('img[src="x"]'), null);
  $('action').value = 'gap';
  $('action').onchange();
  assert.equal($('events').children.length, 1);
  await upload({ size: original.length, text: async () => original });
  assert.equal($('shift').options.length, 3);
  assert.equal($('events').children.length, 52);
});

test('latest smoke appears separately as genuine actionable release alerts', (t) => {
  const {$}=dashboard(t);
  const tray=$('summary').querySelector('.attention');
  assert.match(tray.textContent,/Short validation · not an overnight shift/);
  assert.match(tray.textContent,/2 × new releases/);
  assert.match(tray.textContent,/omega-core · 1.8.1 → 1.9.0/);
  assert.equal(tray.querySelectorAll('a').length,3);
  assert.equal($('summary').querySelectorAll('article').length,2);
  assert.match($('summary').textContent,/December 23 qualified baseline/);
  assert.match($('summary').textContent,/REVIEW \(pending, STALE\) → KEEP \(success, PASS\)/);
});

test('incident investigation filters by reason and preserves raw observations', t=>{
  const {$,dom}=dashboard(t);
  $('incidents').click();
  assert.equal($('investigation').hidden,false);
  const input=$('investigation').querySelector('input');
  input.value='new releases';
  input.dispatchEvent(new dom.window.Event('input'));
  assert.equal($('investigation').querySelectorAll('.incident-item').length,1);
  assert.match($('investigation').textContent,/Final merged-main smoke/);
  assert.match($('investigation').querySelector('article pre').textContent,/3022228d-c0d0-4f1f-9da5-22961e3ad324/);
  assert.equal($('investigation').querySelectorAll('article details').length,2);
  input.value='no matching incident';input.dispatchEvent(new dom.window.Event('input'));
  assert.match($('investigation').textContent,/No matching archived findings/);
});

test('source repair decision center retains actual held attempt and raw reviewer dissent',t=>{
  const {$}=dashboard(t);
  $('repairqueue').click();
  assert.equal($('repairreview').hidden,false);
  assert.match($('repairreview').textContent,/First live source repair · HOLD/);
  assert.match($('repairreview').textContent,/Second live source repair · HOLD/);
  assert.match($('repairreview').textContent,/Third live source repair · HOLD/);
  assert.match($('repairreview').textContent,/Fifth live source repair \(reviewer dissent\) · HOLD/);
  assert.match($('repairreview').textContent,/Independent reviewer: UNAVAILABLE/);
  assert.match($('repairreview').textContent,/Before: 4\/8 · After: 8\/8/);
  assert.match($('repairreview').textContent,/Independent reviewer: REVIEW/);
  assert.match($('repairreview').textContent,/5 held public-fork attempts/);
  assert.match($('repairreview').textContent,/First checkpoint repair · HOLD/);
  assert.match($('repairreview').textContent,/Completed checks before\/after repair: 4 → 4/);
  assert.match($('repairreview').textContent,/Completed checks before\/after repair: 4 → 3/);
  assert.match($('repairreview').textContent,/Operator correction · hard-kill proof/);
  assert.match($('repairreview').textContent,/Total test-stage executions: 2/);
  assert.equal($('repairreview').querySelector('pre').textContent,read('runs/real-repair-2026-12-22/attempt1.jsonl'));
});

test('repair arena displays real mutation matrix and independently inspectable counterexamples', t => {
  const {$}=dashboard(t);
  $('repairarena').click();
  const arena=$('arenaview');
  assert.equal(arena.hidden,false);
  assert.match(arena.textContent,/408Python executions/);
  assert.match(arena.textContent,/49Rejected variants/);
  assert.match(arena.textContent,/Variant 10 · EQUIVALENT/);
  assert.equal(arena.querySelectorAll('.arena-grid button').length,50);
  assert.equal(arena.querySelectorAll('.arena-survive').length,1);
  assert.match(arena.querySelector('.arena-detail').textContent,/All nine sign pairs/);
  const filter=arena.querySelector('select');
  filter.value='reject';filter.onchange();
  assert.equal(arena.querySelectorAll('.arena-grid button').length,49);
  arena.querySelector('.arena-grid button').click();
  assert.match(arena.querySelector('.arena-detail').textContent,/Counterexample: WINDOW=/);
  assert.match(arena.querySelector('.arena-detail').textContent,/Candidate: .* · required:/);
  filter.value='survive';filter.onchange();
  assert.equal(arena.querySelectorAll('.arena-grid button').length,1);
  assert.match(arena.querySelector('.arena-detail').textContent,/8\/8/);
  assert.match(arena.querySelector('.arena-detail').textContent,/Exact candidate SHA-256/);
  const archived=JSON.parse(read('runs/repair-arena-2026-12-23-local/matrix.json'));
  assert.deepEqual(JSON.parse(arena.querySelector('details pre').textContent),archived);
  assert.match(arena.textContent,/Independent live panel · HOLD/);
  assert.match(arena.textContent,/matched 2\/3 fixed cases/);
  assert.match(arena.textContent,/Variant 10 · required KEEP · returned REVIEW/);
  assert.match(arena.textContent,/Omega memory recalled: true/);
  assert.match(arena.querySelector('a').href,/51271248089$/);
  $('repairqueue').click();
  assert.equal(arena.hidden,true);
  assert.match($('repairreview').textContent,/5 held public-fork attempts/);
});


test('CI triage dashboard shows both real false-clear labels, holds them and links exact attempts', t=>{
  const {$}=dashboard(t);
  $('citriage').click();
  const view=$('triageview');
  assert.equal(view.hidden,false);
  assert.match(view.textContent,/1\/3 model labels matched/);
  assert.match(view.textContent,/3\/3 stable receipts/);
  const cards=[...view.querySelectorAll('article')].slice(1);
  assert.equal(cards.length,3);
  const expected=['AGENT · REVIEW','QUALITY · REVIEW','NO_FAILURE · OBSERVED_SUCCESS'];
  const runs=[51271248089,51114363192,51272873813];
  for(let i=0;i<cards.length;i++){
    assert.equal(cards[i].querySelector('h3').textContent,expected[i]);
    assert.equal(cards[i].querySelector('a').href,'https://github.com/upendra512/NightGuard/actions/runs/'+runs[i]+'/attempts/1');
    const receipt=JSON.parse(cards[i].querySelector('pre').textContent).result;
    assert.equal(receipt.advice,'NO_FAILURE');
    assert.equal(receipt.target.run,runs[i]);
    assert.match(cards[i].textContent,new RegExp(receipt.evidenceHash));
    assert.equal(cards[i].querySelectorAll('a').length,receipt.evidence.jobs.length+1);
  }
  assert.match(view.textContent,/not current release approval/);
});


test('release proof dashboard links exact successful jobs and preserves wrong-SHA HOLD', t=>{
  const {$}=dashboard(t);
  $('releaseproof').click();
  const view=$('releaseview');
  assert.equal(view.hidden,false);
  assert.match(view.textContent,/READY · two matching source snapshots/);
  assert.match(view.textContent,/Wrong-SHA negative control · HOLD/);
  assert.match(view.textContent,/not current release approval/);
  assert.match(view.textContent,/Omega memory recalled: true/);
  const archive=JSON.parse(read('runs/release-proof-2026-12-23/receipts.json'));
  const host=archive.positive.receipt;
  assert.deepEqual(JSON.parse(view.querySelector('pre').textContent),archive);
  const links=[...view.querySelectorAll('a')].map(a=>a.href);
  for(const j of host.first.jobs)assert.equal(links.filter(h=>h.endsWith('/job/'+j.id)).length,2);
  assert.equal(links.filter(h=>h.endsWith('/runs/'+host.first.check.id)).length,2);
  assert.match(view.textContent,new RegExp(host.first.analysis.id));
  $('compare').click();assert.equal(view.hidden,true);
});
