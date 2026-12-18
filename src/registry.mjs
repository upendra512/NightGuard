import semver from 'semver';
import { isPin } from './policy.mjs';

// Only these public package names can leave the checkout.
const names = [
  '@future-agi/omega-core',
  '@future-agi/omega-sdk',
  '@future-agi/omega-memory',
  'semver',
];

export async function checkPackage(name, current, get = fetch) {
  if (!names.includes(name) || !isPin(current))
    throw new TypeError('Expected a known public package and an exact version');
  const unknown = { name, current, latest: null, change: 'unknown' };
  const url = 'https://registry.npmjs.org/' + name.replace('/', '%2F') + '/latest';
  try {
    const response = await get(url, { signal: AbortSignal.timeout(12000), redirect: 'error' });
    if (!response.ok) return unknown;
    const data = await response.json();
    const latest = data.version;
    if (data.name !== name || !isPin(latest)) return unknown;
    if (current === latest) return { name, current, latest, change: 'current' };
    const change = semver.gt(current, latest) ? 'ahead' : semver.diff(current, latest);
    return { name, current, latest, change };
  } catch {
    return unknown;
  }
}

export function releases(dependencies, get) {
  return Promise.all(
    names.map((name) => {
      const current = dependencies?.[name];
      if (!isPin(current)) return { name, current: null, latest: null, change: 'unknown' };
      return checkPackage(name, current, get);
    }),
  );
}

// Reconcile only a conservative release flag. The model never sees the lockfile.
// The public package list, not the number of returned rows, defines completeness.
export function reconcileReleases(review, packages, lock) {
  if (!lock || review.advice === 'INVALID' || review.advice === 'UNAVAILABLE') return review;
  const confirmed =
    packages.length === names.length &&
    names.every((name) => {
      const row = packages.find((p) => p?.name === name);
      return (
        row?.change === 'current' &&
        isPin(row.current) &&
        row.current === row.latest &&
        lock.packages?.['']?.dependencies?.[name] === row.current &&
        lock.packages?.['node_modules/' + name]?.version === row.current
      );
    });
  if (!confirmed) return { ...review, decision: 'REVIEW' };
  if (review.advice !== 'REVIEW') return review;
  return { ...review, decision: 'KEEP', reconciled: true };
}
