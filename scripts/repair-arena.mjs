import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { auditGrammar, reviewArena, validAudit } from '../src/repair-arena.mjs';
import { guardPattern, TARGET } from '../src/real-repair.mjs';
import { guardProvider, reviewerProvider } from '../src/provider.mjs';

export async function pinnedSource(get = fetch) {
  const url = 'https://raw.githubusercontent.com/' + TARGET.repo + '/' + TARGET.base + '/' + TARGET.path;
  const response = await get(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Pinned public source unavailable');
  return response.text();
}

export function localArena(source) {
  const audit = auditGrammar(source);
  return { ...audit, passed: validAudit(audit) };
}

export async function liveArena({ source, dir, writer, reviewer, emit }) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const journal = join(dir, 'events.jsonl');
  // Refuse to overwrite or combine separate attempts.
  appendFileSync(journal, '', { flag: 'wx', mode: 0o600 });
  const record = row => {
    const stamped = { time: new Date().toISOString(), ...row };
    appendFileSync(journal, JSON.stringify(stamped) + '\n', { flush: true, mode: 0o600 });
    emit(stamped);
  };
  try {
    const result = await reviewArena({ source, writer, reviewer, memoryPath: join(dir, 'memory.json'), emit: record });
    record({ stage: 'decision', ...result });
    return result;
  } catch (error) {
    record({ stage: 'decision', verdict: 'HOLD', reason: 'EXECUTION_FAILED' });
    throw error;
  }
}

if (import.meta.main) {
  if (!process.argv.includes('--live')) {
    const source = readFileSync(new URL('../examples/real-repair/moving-average.py', import.meta.url), 'utf8');
    const result = localArena(source);
    console.log(JSON.stringify(result, null, 2));
    if (!result.passed) process.exitCode = 1;
  } else {
    if (!process.env.NIGHTGUARD_REVIEWER_HOME || !process.env.NIGHTGUARD_WRITER_HOME)
      throw Error('Require separate local writer and reviewer profiles');
    const result = await liveArena({
      source: await pinnedSource(),
      dir: fileURLToPath(new URL('../.nightguard/repair-arena/', import.meta.url)),
      writer: guardProvider({ writerHome: process.env.NIGHTGUARD_WRITER_HOME, pattern: guardPattern }),
      reviewer: reviewerProvider({ profileHome: process.env.NIGHTGUARD_REVIEWER_HOME }),
      emit: row => console.log(JSON.stringify(row)),
    });
    if (result.verdict !== 'CALIBRATED') process.exitCode = 2;
  }
}
