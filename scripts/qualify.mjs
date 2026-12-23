import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { FileMemoryStore, createMemoryRecord } from '@future-agi/omega-memory';
import { qualifyRelease, auditReleaseProof } from '../src/release-proof.mjs';
import { tirionProvider } from '../src/provider.mjs';

export function parseOptions(args) {
  const filtered=args.filter(a=>a!=='--agent');
  if (args.length-filtered.length>1 || filtered.length>2 ||
      (filtered.length===2 && filtered[0]!=='--expected') || filtered.length===1)
    throw Error('Usage: npm run qualify -- [--expected <sha>] [--agent]');
  return {expected:filtered[1]??null,agent:args.includes('--agent')};
}
export async function persistProof(receipt,dir) {
  auditReleaseProof(receipt);
  mkdirSync(dir,{recursive:true,mode:0o700});
  const content=JSON.stringify(receipt);
  writeFileSync(join(dir,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600,flush:true});
  const path=join(dir,'memory.json');
  const memory=await new FileMemoryStore(path).put(createMemoryRecord({
    scope:'user',ownerId:'nightguard-release',content,tags:['release-proof'],importance:0.9,
  }));
  const recalled=await new FileMemoryStore(path).get(memory.id,{identity:{ownerId:'nightguard-release'}});
  return recalled?.content===content;
}

if (import.meta.main) {
  try {
    const {expected,agent}=parseOptions(process.argv.slice(2));
    const receipt=await qualifyRelease({expected,token:process.env.NIGHTGUARD_GITHUB_TOKEN,
      model:agent?tirionProvider():undefined});
    const recalled=agent?await persistProof(receipt,resolve('.nightguard/release-proof')):null;
    console.log(JSON.stringify({receipt,recalled},null,2));
    if (receipt.decision!=='READY'||(agent&&(!recalled||!['KEEP','REVIEW'].includes(receipt.advice)))) process.exitCode=2;
  } catch {
    console.error('Release evidence unavailable or output already exists; inspect the exact revision.');
    process.exitCode=1;
  }
}
