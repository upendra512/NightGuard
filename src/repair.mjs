import { renderPatch } from './run.mjs';
import { runAgent } from '@future-agi/omega-sdk';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCrew } from './workflow.mjs';
import { atomicWrite, checkpointSaver } from './storage.mjs';
import { isPin, comparePins } from './policy.mjs';
import { decide } from './decide.mjs';
import { inspect } from './inspector.mjs';
import { rehearse } from './rehearsal.mjs';

export const digest = (s) => createHash('sha256').update(s).digest('hex');
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined);

function checkSource(root, input) {
  if (inspect(root).fingerprint !== input.fingerprint) throw new Error('Source changed');
}

function reporter(dir, emit) {
  return (event, details = {}) => {
    const row = { time: new Date().toISOString(), event, ...details };
    appendFileSync(join(dir, 'trace.jsonl'), JSON.stringify(row) + '\n', {
      mode: 0o600,
      flush: true,
    });
    emit(row);
  };
}

// A failed Omega checkpoint has no next nodes. Keep the last resumable
// checkpoint on disk and journal the failure without raw provider errors.
function saveProgress(dir, log) {
  const save = checkpointSaver(dir, log);
  return async (event) => {
    if (event.kind === 'workflow.checkpointed' && event.checkpoint.phase === 'failed') {
      log('checkpoint', {
        step: event.checkpoint.superstep,
        phase: 'failed',
        next: [],
        completed: event.checkpoint.completedNodeIds,
      });
      return;
    }
    await save(event);
  };
}

async function writePin({ dir, model, input, log }) {
  const checkpoint = read(join(dir, 'checkpoint.json'));
  if (checkpoint && JSON.stringify(checkpoint.state?.input) !== JSON.stringify(input))
    throw new Error('Checkpoint does not match source');
  if (checkpoint?.phase === 'finished') return checkpoint.state.nodes;
  log(checkpoint ? 'resume' : 'start', { file: input.file, fingerprint: input.fingerprint });
  const { runner, workflow } = buildCrew(model, saveProgress(dir, log), { writePin: true });
  const result = checkpoint
    ? await runner.resume(workflow, { input }, { checkpoint })
    : await runner.run(workflow, { input });
  if (result.status !== 'succeeded') throw new Error('Omega writer interrupted');
  return result.checkpoints.at(-1).state.nodes;
}

// Never repeat a completed revision, even if the process stopped during verification.
async function revise({ dir, input, model, log }, prior) {
  const path = join(dir, 'revision.json');
  const saved = read(path);
  if (saved) {
    if (saved.fingerprint !== input.fingerprint || saved.prior !== prior)
      throw new Error('Revision receipt mismatch');
    return saved.content;
  }
  log('retry', { reason: 'version outside policy', prior });
  const response = await runAgent(
    {
      name: 'Node pin correction',
      instructions: 'Write one release pin.',
      model: model.id,
      tools: [],
    },
    'Write the entire ' +
      input.file +
      ' file. The verifier rejected ' +
      prior +
      ' because it is not the engine minimum. Return only this exact numeric version: ' +
      input.minimum,
    { providers: [model] },
  );
  const content = isPin(response.content) ? response.content : 'INVALID';
  atomicWrite(path, JSON.stringify({ fingerprint: input.fingerprint, prior, content }));
  return content;
}

function draft(result) {
  return [
    '# Align ' + result.file + ' with the Node engine minimum',
    '',
    'Change ' + result.current + ' to ' + result.proposed + '.',
    'The existing pin fails the engine requirement. The replacement satisfies it.',
    'Git applied and reversed the one-line diff in a temporary directory.',
    '',
    '## Before approval',
    '',
    '- [ ] Inspect repair.patch and test the project on the new runtime.',
    '- [ ] Check CI and SonarQube on the exact candidate commit.',
    '',
    'Patch SHA-256 `' + result.patchHash + '`',
    '',
  ].join('\n');
}

export async function prepareRepair({ root, dir, model, emit = () => {}, verify = rehearse }) {
  const input = inspect(root);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const log = reporter(dir, emit);
  const settings = { input, dir, model, log };
  const nodes = await writePin(settings);
  checkSource(root, input);
  const diagnosis = nodes.diagnose.content;
  let proposed = nodes.repair.content;
  const needsUpgrade = comparePins(input.current, input.minimum) < 0;
  let revisions = 0;
  if (needsUpgrade && diagnosis === 'UPGRADE' && isPin(proposed) && proposed !== input.minimum) {
    proposed = await revise(settings, proposed);
    revisions++;
    checkSource(root, input);
  }
  const decision = decide(input, diagnosis, isPin(proposed) ? proposed : 'INVALID');
  const record = { ...input, ...decision, revisions };
  const receipt = join(dir, 'proposal.json');
  const previous = read(receipt);
  const output = join(dir, 'repair.patch');
  if (decision.verdict !== 'PROPOSE') {
    if (previous || existsSync(output)) throw new Error('Inconsistent prior proposal');
    log('stop', { verdict: decision.verdict });
    return record;
  }
  if (previous) {
    const hash = digest(readFileSync(output));
    if (
      JSON.stringify(previous) !== JSON.stringify({ ...record, patchHash: hash }) ||
      readFileSync(output, 'utf8') !== renderPatch(record)
    )
      throw new Error('Invalid cached proposal');
    atomicWrite(join(dir, 'draft.md'), draft(previous));
    return previous;
  }
  log('verify', { file: input.file, current: input.current, proposed });
  const patch = await verify(input, proposed);
  if (patch !== renderPatch(record)) throw new Error('Unexpected diff');
  checkSource(root, input);
  const result = { ...record, patchHash: digest(patch) };
  atomicWrite(output, patch);
  atomicWrite(join(dir, 'draft.md'), draft(result));
  atomicWrite(receipt, JSON.stringify(result, null, 2) + '\n');
  log('draft', { patchHash: result.patchHash, status: 'awaiting candidate checks' });
  return result;
}
