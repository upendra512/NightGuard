import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { digest } from './repair.mjs';

export const TARGET=Object.freeze({
  repo:'upendra512/bitcoinops.github.io',base:'7608647caa25675c56859439098c1f1eb9095e37',
  branch:'master',path:'_contrib/stats/tx-types.sh',
  sourceHash:'5a006077ccc345b35e75327fdbdb6164d87be0f3306ccaabb91cf2d166b9907a',
});
const original='grep -c scripthash';
export const commands=Object.freeze([original,'grep -cw scripthash','grep -cx scripthash','grep -cx \\"scripthash\\"']);
const anchor=original+' | tr "\\n" " "';
const cases=[
  ['empty',[],0],
  ['one legacy',['scripthash'],1],
  ['one witness',['witness_v0_scripthash'],0],
  ['legacy plus witness',['scripthash','witness_v0_scripthash'],1],
  ['mixed actual types',['scripthash','witness_v0_scripthash','pubkeyhash','scripthash','nulldata','witness_v0_keyhash'],2],
  ['other known types',['nulldata','pubkey','witness_v1_taproot'],0],
  ['synthetic suffix near miss',['unknown-scripthash'],0],
  ['synthetic prefix near miss',['scripthash-legacy'],0],
];
export function materialize(source,command) {
  assert.equal(digest(source),TARGET.sourceHash,'Unexpected source revision');
  assert.ok(commands.includes(command),'Unexpected command');
  assert.equal(source.split(anchor).length,2,'Expected exactly one legacy counting filter');
  return source.replace(anchor,command+' | tr "\\n" " "');
}
const inputFor=values=>values.map(v=>JSON.stringify(v)+'\n').join('');
export function count(command,values) {
  assert.ok(commands.includes(command),'Unauthorized filter');
  const p=spawnSync('/bin/sh',['-c',command+' | tr "\\n" " "'],{
    input:inputFor(values),encoding:'utf8',env:{PATH:'/usr/bin:/bin',LC_ALL:'C'},timeout:5000,maxBuffer:4096,
  });
  const observed=/^([0-9]+) $/.exec(p.stdout??'');
  return p.status===0&&p.stderr===''&&observed?Number(observed[1]):-1;
}
export function exercise(source,command) {
  const candidate=materialize(source,command);
  const syntax=spawnSync('/bin/bash',['-n'],{input:candidate,encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});
  assert.equal(syntax.status,0,'Shell syntax invalid');
  return cases.map(([name,values,expected])=>{
    const observed=count(command,values);
    return {name,expected,observed,pass:expected===observed};
  });
}
export const challenge=Object.freeze(['scripthash','witness_v0_scripthash','unknown-scripthash']);
export function passed(rows){return rows.filter(r=>r.pass).length}

// A full successful receipt is reconstructed from pinned source and real shell
// tests, never interpreted as arbitrary model-provided source or shell input.
export function auditTxReceipt(events,source) {
  assert.deepEqual(events.map(e=>e.stage),['before','writer','after','review','memory','decision']);
  let last=-Infinity;
  for(const row of events) {
    const t=Date.parse(row.time);assert.ok(Number.isFinite(t)&&t>=last);last=t;
  }
  const [before,writer,after,review,memory,decision]=events;
  assert.deepEqual(before.rows,exercise(source,original));
  assert.ok(passed(before.rows)<before.rows.length);
  const command=commands[writer.index];assert.ok(command);
  assert.deepEqual(after.rows,exercise(source,command));
  assert.ok(after.rows.every(r=>r.pass));
  const candidate=materialize(source,command);
  assert.equal(after.hash,digest(candidate));
  assert.equal(review.candidate,count(command,challenge));
  assert.equal(review.baseline,count(original,challenge));
  assert.notEqual(review.candidate,review.baseline);
  assert.equal(memory.recalled,true);
  assert.equal(decision.verdict,'DRAFT');
  assert.equal(decision.hash,after.hash);
  assert.equal(decision.publicationAuthorized,false);
  return {candidate,hash:after.hash,command,before:passed(before.rows),after:passed(after.rows),
    total:after.rows.length,review:candidate!==source&&review.candidate===1&&review.baseline===3,
    memoryRecalled:true};
}
