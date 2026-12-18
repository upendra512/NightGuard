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
