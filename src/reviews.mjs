// Journals arrive in chronological order. Keep the full SHA in the grouping key.
export function groupReviews(rows) {
  const grouped = new Map();
  for (const row of rows) {
    if (row.decision !== 'REVIEW') continue;
    const key = JSON.stringify([row.sha, row.reason]);
    if (!grouped.has(key)) {
      grouped.set(key, {
        sha: row.sha,
        reason: row.reason,
        count: 0,
        first: row.time,
        last: row.time,
      });
    }
    const group = grouped.get(key);
    group.count++;
    group.last = row.time;
  }
  return Array.from(grouped.values());
}

// Count model dissent separately from the final decision, including older
// combined observations whose reason field only mentioned the CI problem.
export function releaseStats(rows) {
  let scans = 0;
  let current = 0;
  let flags = 0;
  for (const row of rows) {
    if (!Array.isArray(row.packages) || row.packages.length !== 4) continue;
    scans++;
    if (!Array.from(row.packages).every((pkg) => pkg?.change === 'current')) continue;
    current++;
    if (row.advice?.split('/').at(-1).trim() === 'REVIEW') flags++;
  }
  return { scans, current, flags };
}
