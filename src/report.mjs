const actions = {
  PROPOSE:
    'Review repair.patch and rerun CI before applying it. The pin meets the declared minimum.',
  SKIP: 'Keep the current pin. It already meets the declared minimum.',
  BLOCK: 'Check the rejected agent response or the configured model. No patch was exported.',
  REVIEW:
    'Review the mismatch manually. The independent check and the proposed repair did not agree.',
};

export function markdown(summary) {
  const { time, verdict, file, current, minimum, proposed, verified, sonar, resumed } = summary;

  return `# NightGuard · Morning report

**${verdict}** · ${time}

${actions[verdict]}

## Node runtime

| File | Current | Minimum | Proposed | Verified | Sonar | Resumed |
|------|---------|---------|---------|---------|-------|---------|
| ${file} | ${current} | ${minimum} | ${proposed} | ${verified} | ${sonar} | ${resumed} |

The original file is unchanged. Verified refers to version compatibility only. CI and the SonarQube gate must be checked separately.
`;
}
