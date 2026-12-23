import { digest } from './repair.mjs';

// Two narrowly scoped statements from the pinned, real NightGuard source.
// The writer can choose a cached or eager expression for either stage. Only
// execution of the independent crash probe establishes which choice works.
export const BASELINE_HASH='1bbcbe2ccdabb87d00f35f1cf7ce5549f9cdf50a245366d9c733a7f515047824';
const before="const before = receipt(dir,'before',check(source));";
const after="const after = receipt(dir, 'after-'+attempt, check(candidate));";
const cachedBefore="const before = await once(dir,'before',()=>check(source));";
const cachedAfter="const after = await once(dir,'after-'+attempt,()=>check(candidate));";
export const options=Object.freeze([before,cachedBefore].flatMap(a=>[after,cachedAfter].map(b=>a+'\n'+b)));
export function normalizeCheckpoint(text){
  const output=typeof text==='string'?text.trim():'';
  return options.includes(output)?output:'INVALID';
}
export function buildCheckpointCandidate(source,response){
  if(digest(source)!==BASELINE_HASH||!options.includes(response))throw Error('Unapproved revision or statements');
  const [a,b]=response.split('\n');
  return source.replace(before,a).replace(after,b);
}
export function isCheckpointProbe(result,expectedChecks){
  return result?.killed===true&&result.receipts===true&&result.firstChecks===2&&
    result.totalChecks===expectedChecks&&result.modelCalls===3&&result.resumed===true&&result.memory===true;
}
