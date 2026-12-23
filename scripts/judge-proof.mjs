// Fast, offline judge path. It replays actual archived data, an OS process
// crash with controlled advice, and the current production Sonar corroborator.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { matrix, auditContext } from './sonar-context-pilot.mjs';
import { sonarCheck } from '../src/github.mjs';
import { auditReleaseProof } from '../src/release-proof.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const execute=path=>JSON.parse(execFileSync(process.execPath,[path],{cwd:root,encoding:'utf8',timeout:90000}));
const archive=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const duration=ms=>Math.floor(ms/3600000)+'h '+Math.floor(ms%3600000/60000)+'m '+(ms%60000/1000).toFixed(3)+'s';

export async function judgeProof() {
  // audit.mjs verifies byte manifests, raw chronology and original decisions.
  const evidence=execute('scripts/audit.mjs');
  const prior=archive('runs/release-proof-2026-12-23/receipts.json');
  const positive=auditReleaseProof(prior.positive.receipt);
  const negative=auditReleaseProof(prior.negative.receipt);
  const crash=execute('test/fixtures/checkpoint-probe.mjs');
  const historical=await auditContext();
  const current=await matrix(sonarCheck);
  const shifts=[evidence,evidence.secondShift].map(s=>({
    observations:s.observations,continuousMs:s.longestMs,gaps:s.gaps,revision:s.revision,complete:s.complete,
  }));
  return {
    mode:'Offline replay; controlled API responses and model replies, real OS crash and Omega persistence',
    shifts, observations:shifts.reduce((n,s)=>n+s.observations,0),
    priorRelease:{positive:positive.ready?'READY':'HOLD',wrongSha:negative.ready?'READY':'HOLD',sha:positive.sha},
    recovery:crash,
    identity:{before:historical.before.passed,after:current.passed,total:current.total,
      falseClearsBefore:historical.before.falseClears,falseClearsAfter:current.falseClears,
      incompleteVariantsRejected:historical.variants.filter(v=>v.passed!==v.total).length},
    preservedDissent:{arena:evidence.liveArena,incidents:evidence.incidentTriage,contextPilot:evidence.contextPilot,contextPanel:evidence.contextPanel},
    passed:shifts.every(s=>s.complete && s.gaps===0) && positive.ready && !negative.ready &&
      crash.killed && crash.firstChecks===2 && crash.totalChecks===2 && crash.resumed && crash.memory &&
      current.passed===current.total && current.falseClears===0,
  };
}
export function renderProof(p) {
  return [
    '# NightGuard | offline judge proof',
    p.mode,
    '',
    ...p.shifts.map((s,i)=>'Shift '+(i+1)+': '+s.observations+' observations | '+duration(s.continuousMs)+' continuous | '+s.gaps+' gaps | '+s.revision),
    'Total: '+p.observations+' observations; not autonomous repair counts.',
    'Historical exact release: '+p.priorRelease.positive+' | wrong SHA: '+p.priorRelease.wrongSha+' (not a current-main claim)',
    'Recovery: SIGKILL='+p.recovery.killed+'; checks at interruption='+p.recovery.firstChecks+
      '; total checks after resume='+p.recovery.totalChecks+'; Omega recalled='+p.recovery.memory,
    'Sonar identity: '+p.identity.before+'/'+p.identity.total+' baseline → '+p.identity.after+'/'+p.identity.total+
      ' current; false clears '+p.identity.falseClearsBefore+' → '+p.identity.falseClearsAfter+
      '; incomplete variants rejected='+p.identity.incompleteVariantsRejected,
    'Preserved live reviewer dissent: arena '+p.preservedDissent.arena.verdict+
      '; '+p.preservedDissent.incidents.reviewed+' failed incidents held for review.',
    'Latest live context pilot: '+p.preservedDissent.contextPilot.verdict+'; advisory panel '+p.preservedDissent.contextPanel.verdict+
      ' (reviewer '+p.preservedDissent.contextPanel.matched+'/'+p.preservedDissent.contextPanel.total+
      ', Omega recalled='+p.preservedDissent.contextPanel.recalled+'); no autonomous publication.',
    'Result: '+(p.passed?'PASS':'HOLD')+' (offline mechanics only; use npm run gate for current main).',
  ].join('\n');
}
if(import.meta.main) {
  const proof=await judgeProof();
  console.log(process.argv.includes('--json')?JSON.stringify(proof,null,2):renderProof(proof));
  if(!proof.passed)process.exitCode=2;
}
