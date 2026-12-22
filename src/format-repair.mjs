import { runAgent } from '@future-agi/omega-sdk';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectFormat, inspect } from './inspector.mjs';
import { comparePins } from './policy.mjs';
import { git } from './git.mjs';
import { digest } from './repair.mjs';

function patchFor({file,pin,current}) {
  const before = pin.endsWith('\n') ? '-' + pin : '-' + pin + '\n\\ No newline at end of file\n';
  return ['--- a/' + file, '+++ b/' + file, '@@ -1 +1 @@',''].join('\n') + before + '+' + current + '\n';
}

function rehearseFormat(facts, patch) {
  const dir = mkdtempSync(join(tmpdir(),'nightguard-format-'));
  try {
    const path = join(dir,facts.file);
    writeFileSync(path,facts.pin);
    writeFileSync(join(dir,'package.json'),JSON.stringify({engines:{node:'>='+facts.minimum}}));
    writeFileSync(join(dir,'candidate.patch'),patch);
    git(['apply','--check','candidate.patch'],dir);
    git(['apply','candidate.patch'],dir);
    if (readFileSync(path,'utf8') !== facts.current+'\n' || inspect(dir).current !== facts.current)
      throw new Error('Unexpected normalized version');
    git(['apply','--reverse','candidate.patch'],dir);
    if (readFileSync(path,'utf8') !== facts.pin) throw new Error('Unexpected reverse result');
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

export async function proposePinFormat({root,model}) {
  const facts = inspectFormat(root);
  const result = {type:'pin-format',file:facts.file,current:facts.current,minimum:facts.minimum,fingerprint:facts.fingerprint};
  if (facts.canonical) return {...result,verdict:'SKIP',reason:'already canonical'};
  if (comparePins(facts.current,facts.minimum)<0)
    return {...result,verdict:'REVIEW',reason:'runtime below minimum; do not hide semantic fault'};
  let advice;
  try {
    const opinion=await runAgent({name:'Runtime pin format reviewer',instructions:'Review exact format only. Never change the version.',model:model.id,tools:[]},
      'The exact installed version satisfies the minimum. Its file has '+(facts.pin.endsWith('\r\n')?'CRLF':'no final LF')+'. KEEP means retain the exact version and normalize only the file ending to a single LF. REVIEW means hold if a version change would be needed. No version change is needed. Output only KEEP or REVIEW.',
      {providers:[model]});
    advice=['UPGRADE','KEEP','REVIEW'].includes(opinion.content)?opinion.content:'INVALID';
  } catch { advice='UNAVAILABLE'; }
  if (inspectFormat(root).fingerprint!==facts.fingerprint)
    return {...result,advice,verdict:'REVIEW',reason:'source changed'};
  if (advice!=='KEEP') return {...result,advice,verdict:'REVIEW',reason:'agent did not approve normalization'};
  const patch=patchFor(facts);
  rehearseFormat(facts,patch);
  if (inspectFormat(root).fingerprint!==facts.fingerprint)
    return {...result,advice,verdict:'REVIEW',reason:'source changed'};
  return {...result,advice,verdict:'PROPOSE',verified:true,patch,patchHash:digest(patch),reason:'awaiting candidate checks; no version change'};
}
