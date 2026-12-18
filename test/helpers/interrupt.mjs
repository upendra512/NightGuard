import { prepareRepair } from '../../src/repair.mjs';

const [root, dir, phase] = process.argv.slice(2);
const wait = () => {
  process.send(phase);
  return new Promise(() => setInterval(() => {}, 1000));
};
let calls = 0;
const model = {
  id: 'test',
  supports: ['text'],
  async generate() {
    const action = ++calls === 1 ? 'diagnose' : 'repair';
    if (phase === action) return wait();
    return { content: calls === 1 ? 'UPGRADE' : '22.18.0' };
  },
};
await prepareRepair({ root, dir, model, verify: wait });
