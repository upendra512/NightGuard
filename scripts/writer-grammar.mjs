import { inspect } from '../src/inspector.mjs';

// Use only the two releases read from this checkout. The model can still choose either one.
const { current, minimum } = inspect(process.argv[2]);
console.log(
  'root ::= ' + [...new Set([current, minimum])].map((pin) => JSON.stringify(pin)).join(' | '),
);
