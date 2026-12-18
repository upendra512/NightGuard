import { groupReviews } from './reviews.mjs';

function cell(value) {
  return String(value ?? '—')
    .replaceAll('|', '\\|')
    .replaceAll(/[\r\n]/g, ' ');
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
    [countChecks, countChecks === 1 ? 'check' : 'checks', '·', countReview, 'flagged for review.', needHuman]
      .join(' ')
      .trim(),
    '',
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
