import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {proposePinFormat} from '../src/format-repair.mjs';
import {digest} from '../src/repair.mjs';
const model=(reply='UPGRADE',mutate=()=>{})=>({id:'format-model',supports:['text'],async generate(){mutate();return {content:reply}}});
function fixture(t,pin,file='.nvmrc'){
 const root=mkdtempSync(join(tmpdir(),'ng-format-test-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 writeFileSync(join(root,file),pin);
 writeFileSync(join(root,'package.json'),JSON.stringify({engines:{node:'>=22.18.0'}}));
 return root;
}
for(const [name,pin,file] of [['missing LF','22.18.0','.nvmrc'],['CRLF','22.18.0\r\n','.node-version']])
test('rehearses '+name+' without changing the numeric version or input',async t=>{
 const root=fixture(t,pin,file);const p=await proposePinFormat({root,model:model()});
 assert.equal(p.verdict,'PROPOSE');assert.equal(p.current,'22.18.0');assert.equal(p.patchHash,digest(p.patch));assert.equal(p.verified,true);assert.equal(readFileSync(join(root,file),'utf8'),pin);
});
test('canonical file skips and below-minimum fault is retained',async t=>{
 assert.equal((await proposePinFormat({root:fixture(t,'22.18.0\n'),model:model()})).verdict,'SKIP');
 assert.equal((await proposePinFormat({root:fixture(t,'20.12.2'),model:model()})).verdict,'REVIEW');
});
for(const pin of ['22','lts/*','22.18.0\nextra',' 22.18.0','v22.18.0'])
test('rejects unbounded pin '+JSON.stringify(pin),async t=>{
 await assert.rejects(proposePinFormat({root:fixture(t,pin),model:model()}));
});
test('dissent and invalid advice do not emit a patch',async t=>{
 const root=fixture(t,'22.18.0');
 for(const reply of ['REVIEW','KEEP','bad'])assert.equal((await proposePinFormat({root,model:model(reply)})).patch,undefined);
});
test('provider failure and changed source do not emit a patch',async t=>{
 const root=fixture(t,'22.18.0');
 const rejected=await proposePinFormat({root,model:model('UPGRADE',()=>{throw Error('unavailable')})});
 assert.equal(rejected.advice,'UNAVAILABLE');assert.equal(rejected.patch,undefined);
 const moved=await proposePinFormat({root,model:model('UPGRADE',()=>writeFileSync(join(root,'.nvmrc'),'22.19.0'))});
 assert.equal(moved.reason,'source changed');assert.equal(moved.patch,undefined);
});
test('symlink is rejected by existing inspector boundary',async t=>{
 const root=fixture(t,'22.18.0');rmSync(join(root,'.nvmrc'));symlinkSync(join(root,'package.json'),join(root,'.nvmrc'));
 await assert.rejects(proposePinFormat({root,model:model()}));
});
