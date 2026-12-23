import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { isPin } from './policy.mjs';
import { normalizeCheckpoint } from './checkpoint-repair.mjs';
import { categories } from './incident.mjs';

const exec = promisify(execFile);
const configNames = [
  'HOME',
  'PATH',
  'TIRION_HOME',
  'TIRION_SETTINGS_PATH',
  'USERPROFILE',
  'SystemRoot',
  'TEMP',
  'TMPDIR',
];

// Treat all text from a coding assistant as untrusted. Nothing except a known
// label or an exact version crosses the handoff or enters an Omega checkpoint.
export function normalize(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (['KEEP', 'UPGRADE', 'MINIMUM', 'CURRENT', 'REVIEW'].includes(value) || isPin(value))
    return value;
  return 'INVALID';
}

function failureKind(error) {
  // Classify locally; never return provider messages, JSON, stderr or prompts.
  const sample=[error?.message,error?.stdout,error?.stderr].filter(x=>typeof x==='string').join(' ');
  if (/context.{0,80}(?:exceed|too (?:large|small|long)|limit|max)|(?:exceed|too long).{0,80}context/i.test(sample)) return 'CONTEXT';
  if (error?.killed || /timed? out|timeout/i.test(sample)) return 'TIMEOUT';
  if (error?.code==='ENOENT') return 'CLI_MISSING';
  return 'OTHER';
}

async function ask(prompt, writerHome, output = normalize, profileHome, onFailure) {
  if (typeof prompt !== 'string' || !prompt || prompt.length > 1024)
    throw new Error('Unexpected input');
  const cwd = await mkdtemp(join(tmpdir(), 'nightguard-ask-'));
  try {
    const env = Object.fromEntries(
      configNames.filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
    );
    // A separate optional local profile can constrain the writer to numeric releases.
    if (writerHome && (prompt.startsWith('Write the entire ') || prompt.startsWith('Write one Python guard') || prompt.startsWith('Write checkpoint statements'))) {
      env.TIRION_HOME = writerHome;
      delete env.TIRION_SETTINGS_PATH;
    }
    if (profileHome) {
      env.TIRION_HOME = profileHome;
      delete env.TIRION_SETTINGS_PATH;
    }
    const { stdout } = await exec(
      'tirion',
      [
        '--mode',
        'ask',
        '--no-subagents',
        '--deny-tool',
        '*',
        '--no-memory-auto-save',
        '--prompt-permission-mode',
        'fail-on-ask',
        '--timeout',
        '320',
        '--max-model-requests',
        '1',
        '--max-output-tokens',
        '90',
        '--format',
        'result-json',
        '--prompt',
        prompt,
      ],
      { cwd, env: { ...env, TIRION_OFFLINE: '1' }, timeout: 340000, maxBuffer: 1048576 },
    );
    const data = JSON.parse(stdout);
    if (data.outcome?.status !== 'completed') {
      const problem=new Error('Incomplete response');
      problem.stdout=stdout;
      throw problem;
    }
    return output(data.final_text);
  } catch (error) {
    onFailure?.(failureKind(error));
    throw new Error('Check the Tirion CLI and your local model server.');
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export function tirionProvider({ writerHome } = {}) {
  return {
    id: 'tirion-local',
    supports: ['text'],
    async generate({ messages }) {
      const prompt = messages.findLast((m) => m.role === 'user')?.content;
      return { content: await ask(prompt, writerHome) };
    },
  };
}

// Guard writer is restricted to a tiny grammar and checked again before application.
export function guardProvider({writerHome, pattern}) {
  return {id:'tirion-guard', supports:['text'], async generate({messages}) {
    const prompt = messages.findLast(m=>m.role==='user')?.content;
    const output = typeof prompt === 'string' && prompt.startsWith('Write one Python guard')
      ? text => typeof text === 'string' && pattern.test(text.trim()) ? text.trim() : 'INVALID'
      : normalize;
    return {content:await ask(prompt, writerHome, output)};
  }};
}

export function reviewerProvider({profileHome,onFailure}) {
  return {id:'tirion-independent-reviewer',supports:['text'],async generate({messages}) {
    const prompt=messages.findLast(m=>m.role==='user')?.content;
    return {content:await ask(prompt,undefined,normalize,profileHome,onFailure)};
  }};
}

export function checkpointProvider({writerHome}={}) {
  return {id:'tirion-checkpoint-writer',supports:['text'],async generate({messages}) {
    const prompt=messages.findLast(m=>m.role==='user')?.content;
    return {content:await ask(prompt,writerHome,normalizeCheckpoint)};
  }};
}

export function normalizeIncident(text) {
  const label = typeof text === 'string' ? text.trim() : '';
  return categories.includes(label) ? label : 'INVALID';
}
export function incidentProvider() {
  return {id:'tirion-incident',supports:['text'],async generate({messages}) {
    const prompt=messages.findLast(m=>m.role==='user')?.content;
    return {content:await ask(prompt,undefined,normalizeIncident)};
  }};
}

// The writer is confined to a separately configured, finite expression profile.
// Never admit arbitrary JS or raw model output to candidate materialization.
export function contextWriterProvider({profileHome,proposals}) {
  return {id:'tirion-sonar-context',supports:['text'],async generate({messages}) {
    const prompt=messages.findLast(m=>m.role==='user')?.content;
    const normalizeExpression=text=>typeof text==='string'&&proposals.includes(text.trim())?text.trim():'INVALID';
    return {content:await ask(prompt,undefined,normalizeExpression,profileHome)};
  }};
}
