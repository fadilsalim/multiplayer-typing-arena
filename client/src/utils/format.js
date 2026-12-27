export function formatTimeMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) {
    return 'DNF';
  }
  const totalMs = Math.max(0, Number(ms));
  const totalSeconds = totalMs / 1000;

  if (totalSeconds >= 60) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = (totalSeconds % 60).toFixed(2).padStart(5, '0');
    return `${minutes}:${seconds}`;
  }

  return `${totalSeconds.toFixed(2)}s`;
}

export function formatLanguageLabel(language) {
  switch ((language || '').toLowerCase()) {
    case 'javascript':
      return 'JavaScript';
    case 'python':
      return 'Python';
    case 'cpp':
      return 'C++';
    case 'english':
      return 'English';
    default:
      return language || 'Text';
  }
}

export function normalizeCode(raw = '') {
  return String(raw)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}
