export function parseBbox(b) {
  if (!Array.isArray(b) || b.length !== 4 || !b.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const [w, s, e, n] = b;
  // Regional queries only: capped at 5 degrees per side.
  if (w < -180 || e > 180 || s < -90 || n > 90 || w >= e || s >= n || e - w > 5 || n - s > 5) return null;
  return b;
}

export const inBbox = ([w, s, e, n], f) =>
  f.longitude >= w && f.longitude <= e && f.latitude >= s && f.latitude <= n;
