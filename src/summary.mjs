import { isRevision } from './sonar.mjs';
import { groupReviews, releaseStats } from './reviews.mjs';

function cell(value) {
  return String(value ?? '—')
    .replaceAll('|', '\\|')
    .replaceAll(/[\r\n]/g, ' ');
}

function handover(rows) {
  const { scans, current, flags } = releaseStats(rows);
  const builds = rows.filter((r) => r.gate);
  const last = builds.at(-1);
  const verified = builds.filter(
    (r) =>
      r.gate === 'PASS' &&
      r.ci === 'success' &&
      isRevision(r.sha) &&
      r.analyzed === r.sha &&
      r.analysisId &&
      r.changed === false,
  ).length;
  const incomplete = rows.filter((r) => r.ok === false).length;
  const notes = [];
  if (last) {
    notes.push(
      `- **Builds** · ${verified} of ${builds.length} have passing CI and a matching Sonar analysis. Latest gate **${cell(last.gate)}**.`,
    );
    const confirmed = builds.filter((r) => r.ciReconciled).length;
    if (confirmed)
      notes.push(
        '  The official Sonar app confirmed ' +
          confirmed +
          ' observations after the CI reviewer requested review.',
      );
    if (['MISSING', 'STALE', 'UNKNOWN'].includes(last.gate))
      notes.push(
        '  Run `npm run gate` to check the current main revision before approving a change.',
      );
    if (last.gate === 'FAIL')
      notes.push(
        '  Open the failing analysis and fix the reported conditions before reviewing a patch.',
      );
  }
  if (scans) {
    const resolved = rows.filter((r) => r.releaseReconciled).length;
    notes.push(
      `- **Dependencies** · All four pins were current in ${current} of ${scans} scans. The model flagged ${flags} of those scans. Lockfile checks resolved ${resolved}.`,
    );
  }
  if (incomplete)
    notes.push(
      `- **Incomplete checks** · ${incomplete} need another attempt. Inspect the failed scopes below.`,
    );
  if (rows.some((r) => r.pin === 'PROPOSE'))
    notes.push(
      '- **Node repair** · Inspect the proposed one-line diff and run CI before applying it.',
    );
  return notes.length ? ['## Morning handover', '', ...notes, ''] : [];
}

function reviewTable(rows) {
  const groups = groupReviews(rows);
  if (!groups.length) return [];
  const lines = [
    '## Review groups',
    '',
    'Repeated reasons are counted by commit. Each observation keeps its original decision.',
    '',
    '| Commit | Reason | Count | First seen UTC | Last seen UTC |',
    '| --- | --- | ---: | --- | --- |',
  ];
  for (const { sha, reason, count, first, last } of groups) {
    const values = [sha?.slice(0, 12), reason, count, first, last];
    lines.push('| ' + values.map(cell).join(' | ') + ' |');
  }
  return [...lines, ''];
}

export function summary(rows) {
  const header = '# NightGuard · Overnight report';
  const countChecks = rows.length;
  const countReview = rows.filter((row) => row.decision === 'REVIEW').length;
  const needHuman = countReview > 0 ? 'A maintainer should inspect the flagged checks.' : '';
  const table = rows
    .map((row) => {
      const time = new Date(row.time).toISOString();
      return (
        '| ' +
        [
          time,
          row.mode,
          row.sha?.slice(0, 8),
          row.ci,
          row.gate,
          row.pin,
          row.updates,
          row.advice,
          row.decision,
          row.reason,
        ]
          .map(cell)
          .join(' | ') +
        ' |'
      );
    })
    .join('\n');
  const dependencies = rows.findLast((row) => row.packages)?.packages ?? [];
  const footer =
    'Changes are only proposed. NightGuard never edits the checkout or merges a change.';
  const lines = [
    header,
    '',
    [
      countChecks,
      countChecks === 1 ? 'check' : 'checks',
      '·',
      countReview,
      'flagged for review.',
      needHuman,
    ]
      .join(' ')
      .trim(),
    '',
    ...handover(rows),
    ...reviewTable(rows),
    '## Observations',
    '',
    '| Time UTC | Scope | Commit | CI | Sonar | Node pin | Package updates | Advice | Decision | Reason |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    table,
    '',
  ];
  if (dependencies.length) {
    lines.push(
      '## Last dependency scan',
      '',
      '| Package | Installed pin | Registry latest | Change |',
      '| --- | --- | --- | --- |',
    );
    for (const { name, current, latest, change } of dependencies) {
      lines.push('| ' + [name, current, latest, change].map(cell).join(' | ') + ' |');
    }
    lines.push('');
  }
  lines.push(
    'A dash means the check was outside this sweep or unavailable. KEEP covers only the checks listed for that sweep.',
    '',
    footer,
    '',
  );
  return lines.join('\n');
}
