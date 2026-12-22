export function parseJournal(raw) {
  if (typeof raw !== 'string' || raw.length > 4000000) throw new Error('Invalid journal size');
  const entries = raw
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
  const rows = entries.filter((row) => row?.event === 'observation');
  if (!rows.length || rows.length > 1000) throw new Error('Expected 1 to 1000 observations');
  const ids = new Set();
  for (const row of rows) {
    const id = row.mode + '-' + row.index;
    if (
      !['ci', 'packages', 'full'].includes(row.mode) ||
      typeof row.time !== 'string' ||
      !Number.isFinite(Date.parse(row.time)) ||
      !Number.isSafeInteger(row.index) ||
      row.index < 1 ||
      ids.has(id) ||
      typeof row.revision !== 'string' ||
      ![row.incomplete, row.ciReconciled].every((x) => x === undefined || typeof x === 'boolean') ||
      !/^[0-9a-f]{40}$/.test(row.revision) ||
      row.revision !== rows[0].revision ||
      !['KEEP', 'REVIEW'].includes(row.decision) ||
      typeof row.ok !== 'boolean' ||
      ![row.advice, row.reason, row.gate, row.analysisId, row.analyzed, row.sha, row.ci].every(
        (x) => x === undefined || typeof x === 'string',
      )
    )
      throw new Error('Malformed, mixed or duplicate observations');
    ids.add(id);
  }
  return rows.sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

// An observation can complete successfully while still needing human review.
export function disposition(row) {
  return row.ok === true && !row.incomplete && row.decision === 'KEEP' ? 'KEEP' : 'REVIEW';
}

export function summarize(rows) {
  let kept = 0,
    incomplete = 0,
    confirmed = 0;
  for (const row of rows) {
    if (disposition(row) === 'KEEP') kept++;
    if (row.ok !== true || row.incomplete) incomplete++;
    if (row.ciReconciled === true) confirmed++;
  }
  const observations = rows.length;
  const reviews = observations - kept;
  return { observations, kept, reviews, incomplete, confirmed };
}


// Group unresolved observations, never rewrite or deduplicate the raw journal.
export function attention(rows) {
  const groups = new Map();
  for (const row of rows) {
    if (disposition(row) === 'KEEP') continue;
    const reason = row.reason || 'Unknown reason';
    const key = JSON.stringify([row.revision, reason]);
    const record = groups.get(key) ?? { reason, revision: row.revision, count: 0, first: row.time, last: row.time, incomplete: 0 };
    record.count++;
    record.last = row.time;
    if (!row.ok || row.incomplete) record.incomplete++;
    groups.set(key, record);
  }
  return [...groups.values()].sort((a,b) => b.incomplete - a.incomplete || b.count - a.count);
}

// Preserve each observation and group by exact recorded revision and reason.
export function incidentGroups(sources) {
  const all = [];
  for (const source of sources) {
    const groups = attention(source.rows);
    for (const group of groups) {
      const rows = source.rows.filter(row => disposition(row) === 'REVIEW' &&
        row.revision === group.revision && (row.reason || 'Unknown reason') === group.reason);
      all.push({...group, source:source.title, rows});
    }
  }
  return all;
}
