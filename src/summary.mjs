function cell(value) {
  return String(value ?? '—')
    .replaceAll('|', '\\|')
    .replaceAll(/[\r\n]/g, ' ');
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
    countChecks + ' checks · ' + countReview + ' flagged for review. ' + needHuman,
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
