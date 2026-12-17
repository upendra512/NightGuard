export function comparePins(a, b) {
  if (!isPin(a) || !isPin(b)) throw new TypeError('Invalid pins');
  const pinA = a.split('.').map(Number);
  const pinB = b.split('.').map(Number);

  for (let i = 0; i < pinA.length; i++) {
    if (pinA[i] !== pinB[i]) {
      return Math.sign(pinA[i] - pinB[i]);
    }
  }

  return 0;
}

export function isPin(value) {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,3})(?:\.(?:0|[1-9]\d{0,3})){2}$/.test(value);
}

export function authorize({ file, current, minimum, proposed }) {
  if (
    !['.nvmrc', '.node-version'].includes(file) ||
    !isPin(current) ||
    !isPin(minimum) ||
    !isPin(proposed)
  ) {
    return 'BLOCK';
  }

  if (comparePins(current, minimum) >= 0) {
    return 'SKIP';
  }

  if (proposed !== minimum) {
    return 'REVIEW';
  }

  return 'PROPOSE';
}
