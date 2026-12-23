import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {contextExperiment,requireContextProfiles} from '../scripts/sonar-context-common.mjs';

test('shared experiment logger is append-only, timestamps facts and holds incomplete runs',async t=>{
  const root=mkdtempSync(join(tmpdir(),'ng-context-common-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [name,result,expected] of [['pass',{verdict:'CALIBRATED'},0],['hold',{verdict:'HOLD'},2],['error',null,1]]){
    const dir=join(root,name),printed=[];
    const options={dir,success:'CALIBRATED',failure:{publicationAuthorized:false},print:r=>printed.push(JSON.parse(r)),
      run:emit=>{emit({stage:'source',hash:'pinned'});if(!result)throw Error('private failure');return result;}};
    assert.equal(await contextExperiment(options),expected);
    const path=join(dir,'events.jsonl'), original=readFileSync(path,'utf8');
    assert.deepEqual(original.trim().split('\n').map(JSON.parse),printed);
    assert.equal(printed[0].stage,'source');
    assert.equal(printed.at(-1).stage,'decision');
    assert.ok(printed.every(row=>Number.isFinite(Date.parse(row.time))));
    if(!result)assert.equal(printed.at(-1).reason,'EXECUTION_FAILED');
    assert.doesNotMatch(original,/private failure/);
    await assert.rejects(contextExperiment(options),/EEXIST/);
    assert.equal(readFileSync(path,'utf8'),original);
  }
  assert.deepEqual(requireContextProfiles({NIGHTGUARD_WRITER_HOME:'writer',NIGHTGUARD_REVIEWER_HOME:'review'}),
    {writerHome:'writer',reviewHome:'review'});
  assert.throws(()=>requireContextProfiles({}));
  assert.throws(()=>requireContextProfiles({NIGHTGUARD_WRITER_HOME:'writer'}));
});
