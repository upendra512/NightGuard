import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { tirionProvider, guardProvider, reviewerProvider, checkpointProvider, incidentProvider, contextWriterProvider } from '../src/provider.mjs';
import { guardPattern } from '../src/real-repair.mjs';

test(
  'the CLI adapter isolates secrets, denies tools and rejects invalid output',
  {
    skip: process.platform === 'win32',
  },
  async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'nightguard-cli-'));
    const trace = join(root, 'trace.json');
    const original = { ...process.env };
    t.after(() => {
      process.env.PATH = original.PATH;
      if (original.NIGHTGUARD_GITHUB_TOKEN === undefined)
        delete process.env.NIGHTGUARD_GITHUB_TOKEN;
      else process.env.NIGHTGUARD_GITHUB_TOKEN = original.NIGHTGUARD_GITHUB_TOKEN;
      rmSync(root, { recursive: true, force: true });
    });
    process.env.NIGHTGUARD_GITHUB_TOKEN = 'test-only-sentinel';
    process.env.PATH = root + ':' + original.PATH;
    writeFileSync(
      join(root, 'tirion'),
      `#!/usr/bin/env node
const args = process.argv.slice(2);
const text = args.at(-1);
require('node:fs').writeFileSync(${JSON.stringify(trace)}, JSON.stringify({
  args, cwd: process.cwd(), token: process.env.NIGHTGUARD_GITHUB_TOKEN,
  offline: process.env.TIRION_OFFLINE, home: process.env.TIRION_HOME
}));
if (text === 'fail') { console.error('sensitive'); process.exit(1); }
if (text === 'context test') { console.error('context length exceeds limit; secret test-only-sentinel'); process.exit(1); }
const guard = 'if WINDOW <= 0 or FIELD < 0: sys.exit("window and field must be positive integers")';
const checkpoint = "const before = await once(dir,'before',()=>check(source));\\nconst after = await once(dir,'after-'+attempt,()=>check(candidate));";
const result = text.startsWith('Write checkpoint statements') ? (text.endsWith('bad')?'invalid':checkpoint) : text.startsWith('Write one Python guard') ? (text.endsWith('bad') ? 'token-like text' : guard) : text;
console.log(JSON.stringify({outcome:{status:text === 'stop' ? 'stopped':'completed'},final_text:result}));
`,
      { mode: 0o700 },
    );
    const provider = tirionProvider();
    const ask = (content) => provider.generate({ messages: [{ role: 'user', content }] });
    assert.deepEqual(await ask('KEEP'), { content: 'KEEP' });
    const info = JSON.parse(readFileSync(trace, 'utf8'));
    assert.equal(info.offline, '1');
    assert.equal(info.token, undefined);
    assert.equal(existsSync(info.cwd), false);
    assert.ok(info.args.includes('--no-subagents'));
    for (const [flag, expected] of [
      ['--mode', 'ask'],
      ['--deny-tool', '*'],
      ['--max-model-requests', '1'],
    ]) {
      assert.equal(info.args[info.args.indexOf(flag) + 1], expected);
    }
    assert.deepEqual(await ask('KEEP or REVIEW'), { content: 'INVALID' });
    for (const invalid of ['stop', 'fail']) {
      await assert.rejects(ask(invalid), {
        message: 'Check the Tirion CLI and your local model server.',
      });
    }
    await assert.rejects(ask('x'.repeat(1025)), /Unexpected input/);
    const writer = guardProvider({writerHome:root, pattern:guardPattern});
    const write = content => writer.generate({messages:[{role:'user',content}]});
    assert.equal((await write('KEEP')).content,'KEEP');
    const result = await write('Write one Python guard');
    assert.ok(guardPattern.test(result.content));
    assert.equal(JSON.parse(readFileSync(trace,'utf8')).home,root);
    assert.equal((await write('Write one Python guard bad')).content,'INVALID');
    await assert.rejects(writer.generate({messages:[]}), /Unexpected input/);
    const checkpoint=checkpointProvider({writerHome:root});
    const request=content=>checkpoint.generate({messages:[{role:'user',content}]});
    assert.match((await request('Write checkpoint statements')).content,/await once/);
    assert.equal(JSON.parse(readFileSync(trace,'utf8')).home,root);
    assert.equal((await request('Write checkpoint statements bad')).content,'INVALID');
    const incident=incidentProvider();
    assert.equal((await incident.generate({messages:[{role:'user',content:'QUALITY'}]})).content,'QUALITY');
    assert.equal((await incident.generate({messages:[{role:'user',content:'invalid'}]})).content,'INVALID');
    const context=contextWriterProvider({profileHome:root,proposals:['valid expression']});
    const contextAsk=content=>context.generate({messages:[{role:'user',content}]});
    assert.equal((await contextAsk('valid expression')).content,'valid expression');
    assert.equal(JSON.parse(readFileSync(trace,'utf8')).home,root);
    assert.equal((await contextAsk('other')).content,'INVALID');
    const failures=[];
    const reviewer=reviewerProvider({profileHome:root,onFailure:x=>failures.push(x)});
    assert.equal((await reviewer.generate({messages:[{role:'user',content:'KEEP'}]})).content,'KEEP');
    assert.equal(JSON.parse(readFileSync(trace,'utf8')).home,root);
    await assert.rejects(reviewer.generate({messages:[{role:'user',content:'context test'}]}),/Check the Tirion/);
    assert.deepEqual(failures,['CONTEXT']);
    await assert.rejects(reviewer.generate({messages:[{role:'user',content:'stop'}]}));
    assert.deepEqual(failures,['CONTEXT','OTHER']);
  },
);
