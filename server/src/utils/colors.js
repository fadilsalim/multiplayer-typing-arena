export const PLAYER_COLORS = [
  '#FF6B6B',
  '#4ECDC4',
  '#FFE66D',
  '#A78BFA',
  '#F472B6',
  '#38BDF8',
  '#FB923C',
  '#34D399',
  '#FACC15',
  '#818CF8',
  '#F87171',
  '#2DD4BF',
];

function hslToHex(h, s, l) {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;

  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    [r, g, b] = [c, x, 0];
  } else if (h < 120) {
    [r, g, b] = [x, c, 0];
  } else if (h < 180) {
    [r, g, b] = [0, c, x];
  } else if (h < 240) {
    [r, g, b] = [0, x, c];
  } else if (h < 300) {
    [r, g, b] = [x, 0, c];
  } else {
    [r, g, b] = [c, 0, x];
  }

  const toHex = (value) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function assignPlayerColor(usedColors = new Set()) {
  const normalizedUsed = new Set(
    Array.from(usedColors, (color) => String(color).toUpperCase())
  );

  for (const color of PLAYER_COLORS) {
    if (!normalizedUsed.has(color.toUpperCase())) {
      return color;
    }
  }

  // Deterministic fallback when more than 12 players join a room
  let idx = 0;
  while (idx < 360) {
    const hue = (idx * 137.508) % 360;
    const candidate = hslToHex(hue, 78, 62);
    if (!normalizedUsed.has(candidate)) {
      return candidate;
    }
    idx += 1;
  }

  return '#FFFFFF';
}
