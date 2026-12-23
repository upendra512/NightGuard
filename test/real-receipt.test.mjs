import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repairReal, guardOptions, applyGuard, exercise } from '../src/real-repair.mjs';
import { auditRealReceipt, auditCompactReceipt } from '../src/real-receipt.mjs';
import { publicEvent } from '../scripts/real-repair.mjs';
import { digest } from '../src/repair.mjs';
const source=readFileSync(new URL('../examples/real-repair/moving-average.py',import.meta.url),'utf8');
const good='if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
const bad='if WINDOW < 0 and FIELD < 0: sys.exit("window and field must be positive integers")';
test('replays candidate and all control outputs; altered decision and output are rejected',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'real-audit-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const rows=[],replies=['UPGRADE',bad,good,'KEEP'];
  const model={id:'test-audit', supports:['text'], async generate(){return {content:replies.shift()}}};
  const result=await repairReal({source,dir,model,emit:row=>rows.push(row)});
  rows.push({stage:'decision',result});
  const audit=auditRealReceipt(rows,source);
  assert.equal(audit.attempts,2);
  assert.equal(audit.disposition,'DRAFT');
  const compact=rows.map(publicEvent);
  assert.equal(auditCompactReceipt(compact,source,guardOptions).candidateHash,audit.candidateHash);
  assert.ok(!JSON.stringify(compact).includes('sys.exit'));
  for (const field of ['draft','attempt']) {
    const changed=structuredClone(compact); changed.at(-1)[field]=false;
    assert.throws(()=>auditCompactReceipt(changed,source,guardOptions));
  }
  assert.throws(()=>publicEvent({stage:'invalid'}));
  for (const modify of [
    copy=>{copy.at(-1).result.candidateHash='forged'},
    copy=>{copy.find(r=>r.stage==='before').rows[0].pass=true},
    copy=>{copy.find(r=>r.stage==='review').review='REVIEW'},
    copy=>{copy.find(r=>r.stage==='memory').memory.recalled=false},
    copy=>{copy.splice(copy.findIndex(r=>r.stage==='writer'),1)},
  ]) {
    const copy=structuredClone(rows);modify(copy);assert.throws(()=>auditRealReceipt(copy,source));
  }
});
test('reproduce all five genuine live HOLDs without accepting any as a draft',()=>{
  const folder=new URL('../runs/',import.meta.url);
  const read=name=>readFileSync(new URL(name,folder),'utf8').trim().split('\n').map(JSON.parse);
  const first=read('real-repair-2026-12-22/attempt1.jsonl');
  const second=read('real-repair-2026-12-22-followup/attempt2.jsonl');
  assert.equal(first.find(r=>r.stage==='writer').guard,good);
  const actual=first.find(r=>r.stage==='after');
  const candidate=applyGuard(source,good);
  assert.equal(digest(candidate),actual.candidateHash);
  assert.deepEqual(actual.rows,exercise(candidate));
  const replay=exercise(candidate);
  assert.deepEqual(second.find(r=>r.stage==='after').passing,replay.map(r=>r.pass));
  assert.equal(guardOptions[second.find(r=>r.stage==='writer').guardCode],good);
  assert.equal(first.find(r=>r.stage==='review').review,'REVIEW');
  assert.equal(second.find(r=>r.stage==='review').code,1);
  assert.throws(()=>auditRealReceipt(first,source));
  const before=exercise(source);
  for(const [file,code] of [
    ['real-repair-2026-12-22-followup/attempt2.jsonl',1],
    ['real-repair-2026-12-22-third/attempt3.jsonl',1],
    ['real-repair-2026-12-22-fourth/attempt4.jsonl',3],
    ['real-repair-2026-12-23-fifth/attempt5.jsonl',1]
  ]) {
    const held=read(file);
    assert.deepEqual(held.map(r=>r.stage),['before','diagnosis','writer','after','review','decision']);
    assert.ok(held.every((r,i)=>i===0||r.time>=held[i-1].time));
    assert.deepEqual(held[0].passing,before.map(r=>r.pass));
    assert.deepEqual(held[0].exits,before.map(r=>r.status));
    assert.equal(held[1].code,0);assert.equal(guardOptions[held[2].guardCode],good);
    assert.deepEqual(held[3].passing,replay.map(r=>r.pass));
    assert.deepEqual(held[3].exits,replay.map(r=>r.status));
    assert.equal(held[4].code,code);
    assert.equal(held[5].draft,false);assert.equal(held[5].attempt,0);
    assert.throws(()=>auditCompactReceipt(held,source,guardOptions));
  }
});
