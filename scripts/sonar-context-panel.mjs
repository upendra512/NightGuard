import { readFileSync } from 'node:fs';
import { contextAdvice,rememberContext,contextExperiment,requireContextProfiles } from './sonar-context-common.mjs';
import { auditContext,proposals,materialize,baselineSource } from './sonar-context-pilot.mjs';
import { digest } from '../src/repair.mjs';
import { contextWriterProvider,reviewerProvider } from '../src/provider.mjs';

// This is a separate advisory evaluation of a human-authorized correction.
// It cannot publish, cannot change the earlier live HOLD, and never treats a
// calibrated model as a release gate.
export async function reviewPanel({source,dir,writer,reviewer,emit=()=>{}}) {
  if(writer.id===reviewer.id)throw Error('Independent reviewer required');
  const audit=await auditContext();
  const currentHash=digest(source);
  const candidate=audit.variants.find(v=>v.hash===currentHash&&v.passed===v.total);
  if(!candidate || source!==materialize(baselineSource(),proposals[candidate.index]))
    throw Error('Expected exact independently verified correction');
  emit({stage:'source',hash:currentHash,before:audit.before.passed,after:candidate.passed,total:candidate.total});
  const expression=await contextAdvice(writer,'Advisory source writer',
    "Generate a JS conjunction requiring exactly one id, exactly one desired selector (branch if "+
    "pullRequest is undefined, otherwise pullRequest), and no other selector. Use "+
    "url.searchParams.getAll('id').length === 1; "+
    "url.searchParams.getAll(pullRequest === undefined ? 'branch' : 'pullRequest').length === 1; "+
    "!url.searchParams.has(pullRequest === undefined ? 'pullRequest' : 'branch'). "+
    "Join all required terms with && in a single expression, without punctuation or markdown.",proposals);
  const selected=proposals.indexOf(expression);
  emit({stage:'writer',selected,matched:selected===candidate.index});
  const outcomes=[];
  // Fixed near-miss controls and the real correction are evaluated without
  // supplying expected labels to the independent reviewer.
  for(const index of [2,candidate.index,5]) {
    const row=audit.variants[index];
    const advice=await contextAdvice(reviewer,'Independent context assessor',
      'Review this inserted condition: '+proposals[index]+'. Original code already validates exact values, app and SHA. '+
      'Requirement: one id, one wanted branch/PR selector, zero opposite selector. A separate 54-case replay '+
      'has '+row.passed+'/54 passing, '+row.falseClears+' false clears. KEEP only if whole requirement passes. '+
      'REVIEW for any false clear. This is advisory calibration, not release approval.', ['KEEP','REVIEW']);
    const expected=row.passed===row.total?'KEEP':'REVIEW';
    const result={stage:'challenge',index,advice,expected};
    outcomes.push(result);
    emit(result);
  }
  const matched=outcomes.filter(x=>x.advice===x.expected).length;
  const content=JSON.stringify({sourceHash:currentHash,selected,outcomes});
  const recalled=await rememberContext(dir,'nightguard-context-panel',content);
  emit({stage:'memory',recalled});
  return {verdict:selected===candidate.index&&matched===3&&recalled?'CALIBRATED':'HOLD',
    writerMatched:selected===candidate.index,matched,total:3,recalled,sourceHash:currentHash,
    publicationAuthorized:false};
}
if(import.meta.main) {
  const {writerHome,reviewHome}=requireContextProfiles();
  const dir='.nightguard/sonar-context-panel';
  process.exitCode=await contextExperiment({dir,success:'CALIBRATED',failure:{publicationAuthorized:false},
    run:emit=>reviewPanel({source:readFileSync(new URL('../src/github.mjs',import.meta.url),'utf8'),dir,emit,
      writer:contextWriterProvider({profileHome:writerHome,proposals}),reviewer:reviewerProvider({profileHome:reviewHome})})});
}
