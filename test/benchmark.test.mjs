import test from 'node:test';
import assert from 'node:assert/strict';
import { benchmark } from '../scripts/benchmark.mjs';
import { execFileSync } from 'node:child_process';

test('controlled benchmark exercises real Omega workflows and blocks bad advice',async()=>{
  const result=await benchmark();
  assert.equal(result.total,14);
  assert.equal(result.passed,result.total);
  assert.ok(result.cases.every(x=>x.calls>0 && x.elapsedMs>=0));
  assert.equal(result.cases.find(x=>x.name==='corrected unsafe version').calls,3);
});
test('standalone benchmark emits evidence without making service calls',()=>{
  const result=JSON.parse(execFileSync(process.execPath,['scripts/benchmark.mjs'],{encoding:'utf8'}));
  assert.equal(result.passed,14);
  assert.match(result.mode,/controlled responses/);
});
