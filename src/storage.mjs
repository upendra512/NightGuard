import { renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

export function atomicWrite(path, text) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(tmp, text, { flag: 'wx', mode: 0o600, flush: true });
    renameSync(tmp, path);
  } finally {
    rmSync(tmp, { force: true });
  }
}

export function checkpointSaver(dir, log) {
  return async (event) => {
    if (event.kind !== 'workflow.checkpointed') return;
    const { checkpoint } = event;
    atomicWrite(join(dir, 'checkpoint.json'), JSON.stringify(checkpoint));
    await log('checkpoint', {
      step: checkpoint.superstep,
      phase: checkpoint.phase,
      next: checkpoint.nextNodeIds,
      completed: checkpoint.completedNodeIds,
    });
  };
}
