import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inspect } from './inspector.mjs';
import { buildCrew } from './workflow.mjs';
import { checkpointSaver, atomicWrite } from './storage.mjs';
import { decide } from './decide.mjs';
import { markdown } from './report.mjs';
import { authorize, isPin } from './policy.mjs';

function readJSON(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
}

function reporter(dir) {
  return (event, details) => {
    const record = { time: new Date().toISOString(), event, ...details };
    appendFileSync(join(dir, 'events.jsonl'), JSON.stringify(record) + '\n', {
      mode: 0o600,
      flush: true,
    });
  };
}

// Render an inert diff from validated facts. No agent has a shell or a Git credential.
export function renderPatch({ file, current, proposed }) {
  return [`--- a/${file}`, `+++ b/${file}`, '@@ -1 +1 @@', '-' + current, '+' + proposed, ''].join(
    '\n',
  );
}

async function infer({ dir, model, input, log, checkpoint }) {
  if (checkpoint?.phase === 'finished') return checkpoint.state.nodes;
  const { runner, workflow } = buildCrew(model, checkpointSaver(dir, log));
  const result = checkpoint
    ? await runner.resume(workflow, { input }, { checkpoint })
    : await runner.run(workflow, { input });
  if (result.status !== 'succeeded') throw new Error('Omega did not complete the workflow');
  return result.checkpoints.at(-1).state.nodes;
}

function ensureCurrent(facts, fingerprint) {
  if (facts.fingerprint !== fingerprint) throw new Error('Source changed. Start a new run.');
}

function validateResult(result, input) {
  const sameInput = ['file', 'current', 'minimum', 'fingerprint'].every(
    (field) => result?.[field] === input[field],
  );
  const basic =
    sameInput &&
    ['PROPOSE', 'SKIP', 'BLOCK', 'REVIEW'].includes(result.verdict) &&
    typeof result.verified === 'boolean' &&
    typeof result.resumed === 'boolean' &&
    result.sonar === 'Not checked' &&
    Number.isFinite(Date.parse(result.time));
  const validProposal = isPin(result?.proposed);
  const verified =
    result?.verified === true &&
    ['PROPOSE', 'SKIP'].includes(result.verdict) &&
    validProposal &&
    (result.verdict !== 'SKIP' || result.proposed === input.current) &&
    authorize({ ...input, proposed: result.proposed }) === result.verdict;
  const unverified =
    result?.verified === false &&
    ((result.verdict === 'REVIEW' && validProposal) ||
      (result.verdict === 'BLOCK' && result.proposed === 'invalid'));
  if (!basic || (!verified && !unverified)) throw new Error('Invalid cached result');
}

export async function run({ root, dir, model }) {
  const input = inspect(root);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  const log = reporter(dir);
  const receipt = join(dir, 'result.json');
  const previous = readJSON(receipt);
  if (previous) {
    ensureCurrent(input, previous.fingerprint);
    validateResult(previous, input);
    const patch = join(dir, 'repair.patch');
    if (previous.verdict === 'PROPOSE') {
      if (!existsSync(patch) || readFileSync(patch, 'utf8') !== renderPatch(previous)) {
        throw new Error('Cached patch missing or changed. Inspect the run directory.');
      }
    } else if (existsSync(patch)) {
      throw new Error('Unexpected patch for a non-proposal');
    }
    return previous;
  }
  const checkpoint = readJSON(join(dir, 'checkpoint.json'));
  if (checkpoint) ensureCurrent(input, checkpoint.state.input.fingerprint);
  log(checkpoint ? 'resume' : 'start', {
    file: input.file,
    fingerprint: input.fingerprint,
    model: model.id,
  });
  try {
    const nodes = await infer({ dir, model, input, log, checkpoint });
    ensureCurrent(inspect(root), input.fingerprint);
    const decision = decide(input, nodes.diagnose.content, nodes.repair.content);
    const summary = {
      ...input,
      ...decision,
      resumed: Boolean(checkpoint),
      sonar: 'Not checked',
      time: new Date().toISOString(),
    };
    if (decision.verdict === 'PROPOSE' && decision.verified) {
      atomicWrite(join(dir, 'repair.patch'), renderPatch(summary));
    }
    atomicWrite(join(dir, 'morning.md'), markdown(summary));
    log('decision', summary);
    atomicWrite(receipt, JSON.stringify(summary, null, 2) + '\n');
    return summary;
  } catch (error) {
    log('stopped', { reason: 'Review the local failure before continuing' });
    throw error;
  }
}
