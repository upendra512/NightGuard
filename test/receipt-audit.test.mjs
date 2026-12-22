import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { auditPilot, verifyManifest } from '../src/receipt-audit.mjs';

const folder='runs/competitive-2026-12-22';
const receipt=readFileSync(folder+'/attempt2.jsonl','utf8');
const read = name => readFileSync(name);
test('archived attempts are not counted as successful merely because one repo was cleared',()=>{
  assert.equal(auditPilot(read(folder+'/attempt1.jsonl').toString()).passed,false);
  assert.deepEqual(auditPilot(receipt),{format:'REVIEW',kept:1,guards:undefined,passed:false});
});
test('receipt audit rejects premature KEEP, bad chronology, missing events and mismatched counts',()=>{
  const edits=[
    r=>r.pop(),
    r=>r[1].loggedAt='2000-01-01T00:00:00Z',
    r=>r[1].data.elapsedMs=0,
    r=>r[1].data.result.rows[0].analysis.analyzed='b'.repeat(40),
    r=>r[1].data.result.rows[0].app=false,
    r=>r[1].data.result.kept=2,
    r=>r[0].data.result.patch='should not exist',
  ];
  for(const edit of edits){
    const rows=receipt.trim().split('\n').map(JSON.parse);edit(rows);
    assert.throws(()=>auditPilot(rows.map(JSON.stringify).join('\n')));
  }
});
test('manifest coverage is fixed; altered bytes and missing or extra rows fail',()=>{
 const bytes=Buffer.from('original');
 const checksum=createHash('sha256').update(bytes).digest('hex');
 const manifest=checksum+'  evidence.json\n';
 const fake=(body=bytes,rows=manifest)=>(name)=>Buffer.from(name.endsWith('SHA256SUMS')?rows:body);
 assert.equal(verifyManifest(fake(),'archive',['evidence.json']),1);
 assert.throws(()=>verifyManifest(fake('altered'),'archive',['evidence.json']));
 assert.throws(()=>verifyManifest(fake(bytes,''),'archive',['evidence.json']));
 assert.throws(()=>verifyManifest(fake(bytes,manifest+manifest),'archive',['evidence.json']));
});
test('guarded proposal receipt requires the exact format-only patch, all guard outcomes and stable repositories',()=>{
 const rows=receipt.trim().split('\n').map(JSON.parse);
 const format=rows[0].data.result;
 const patch='--- a/.nvmrc\n+++ b/.nvmrc\n@@ -1 +1 @@\n-22.18.0\n\\ No newline at end of file\n+22.18.0\n';
 Object.assign(format,{verdict:'PROPOSE',advice:'KEEP',verified:true,patch,patchHash:createHash('sha256').update(patch).digest('hex')});
 rows.splice(1,0,{loggedAt:rows[0].loggedAt,data:{event:'guard-receipt',elapsedMs:rows[0].data.elapsedMs,result:{belowMinimum:true,ambiguousBlocked:true,unchanged:true}}});
 const encode=()=>rows.map(JSON.stringify).join('\n');
 assert.equal(auditPilot(encode(),true).passed,true);
 rows[1].data.result.fake=true;
 assert.throws(()=>auditPilot(encode(),true));
 delete rows[1].data.result.fake;
 rows[1].data.result.belowMinimum=false;
 assert.equal(auditPilot(encode(),true).passed,false);
 format.patch=patch.replace('+22.18.0\n','+24.0.0\n');
 format.patchHash=createHash('sha256').update(format.patch).digest('hex');
 assert.throws(()=>auditPilot(encode(),true),/preserve the numeric version/);
});
