import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { isPin } from './policy.mjs';

// The operator chooses a checkout, never an arbitrary filename. Resolve the
// directory once; restrict reads to the three known root files.
function smallFile(root, name, limit) {
  if (!['.nvmrc', '.node-version', 'package.json'].includes(name))
    throw new Error('Unexpected input filename');
  const path = join(root, name);
  if (dirname(path) !== root) throw new Error('Input escaped checkout');
  const before = lstatSync(path);
  if (!before.isFile() || realpathSync(path) !== path)
    throw new Error('Expected a regular input file');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size > limit || info.dev !== before.dev || info.ino !== before.ino)
      throw new Error('Unsafe, replaced or oversized input file');
    const bytes = Buffer.alloc(limit + 1);
    let size = 0;
    while (size < bytes.length) {
      const n = readSync(fd, bytes, size, bytes.length - size);
      if (!n) break;
      size += n;
    }
    if (size !== info.size) throw new Error('Input changed during inspection');
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes.subarray(0, size),
    );
  } finally {
    closeSync(fd);
  }
}

function parseMinimum(text) {
  let range;
  try {
    range = JSON.parse(text)?.engines?.node;
  } catch {
    throw new Error('Cannot parse package.json');
  }
  if (typeof range !== 'string' || !range.startsWith('>=') || !isPin(range.slice(2))) {
    throw new Error('Expected a Node engine of the form >=x.y.z');
  }
  return range.slice(2);
}

function pinInputs(root) {
  if (typeof root !== 'string' || !root.trim()) throw new Error('Expected a checkout directory');
  root = realpathSync(root);
  if (!lstatSync(root).isDirectory()) throw new Error('Expected a checkout directory');
  const files = ['.nvmrc', '.node-version'].filter((name) =>
    lstatSync(join(root, name), { throwIfNoEntry: false }),
  );
  if (files.length !== 1) throw new Error('Expected exactly one Node version file');
  const [file] = files;
  const pin = smallFile(root, file, 32);
  const manifest = smallFile(root, 'package.json', 65536);
  const minimum = parseMinimum(manifest);
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([file, pin, manifest]))
    .digest('hex');
  return { file, pin, minimum, fingerprint };
}

export function inspect(root) {
  const { file, pin, minimum, fingerprint } = pinInputs(root);
  const current = pin.slice(0, -1);
  if (!pin.endsWith('\n') || !isPin(current))
    throw new Error('Expected a single release pin with a final LF');
  return { file, current, minimum, fingerprint };
}

// A separate repair type for exact-version files with only an EOF/CRLF fault.
// Never reinterpret aliases, prefixes, comments, whitespace or a version change.
export function inspectFormat(root) {
  const { file, pin, minimum, fingerprint } = pinInputs(root);
  const current = pin.replace(/\r?\n$/, '');
  if (!isPin(current)) throw new Error('Expected exactly one numeric pin');
  return { file, pin, current, minimum, fingerprint, canonical: pin === current + '\n' };
}
