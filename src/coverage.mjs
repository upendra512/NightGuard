export function coverage(windows) {
  if (!Array.isArray(windows) || windows.length === 0) {
    throw new Error('No windows provided');
  }

  for (const { start, end } of windows) {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start)
      throw new RangeError('Invalid activity window');
  }
  const sortedWindows = windows.slice().sort((a, b) => a.start - b.start);

  let longestMs = 0;
  let totalMs = 0;
  let gaps = 0;

  let currentStart = sortedWindows[0].start;
  let currentEnd = sortedWindows[0].end;

  for (let i = 1; i < sortedWindows.length; i++) {
    const window = sortedWindows[i];
    if (window.start <= currentEnd) {
      currentEnd = Math.max(currentEnd, window.end);
    } else {
      longestMs = Math.max(longestMs, currentEnd - currentStart);
      totalMs += currentEnd - currentStart;
      gaps++;
      currentStart = window.start;
      currentEnd = window.end;
    }
  }

  longestMs = Math.max(longestMs, currentEnd - currentStart);
  totalMs += currentEnd - currentStart;

  return { longestMs, totalMs, gaps };
}
