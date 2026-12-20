import { inspect } from '../src/inspector.mjs';

// Use only the two releases read from this checkout. The model can still choose either one.
if (process.argv.length !== 2) throw new Error('Run from a trusted checkout; no file arguments accepted');
const { current, minimum } = inspect(process.cwd());
console.log(
  'root ::= ' + [...new Set([current, minimum])].map((pin) => JSON.stringify(pin)).join(' | '),
);
