import { TYPES } from '../../services/rules.js';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_FUTURE_MS = 5 * 60_000;
const MAX_AGE_MS = 7 * 86400_000;
const inRange = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

export function validate(o, now = Date.now()) {
  if (!o || typeof o !== 'object') return 'not an object';
  if (typeof o.observation_id !== 'string' || !ID.test(o.observation_id)) return 'invalid observation_id';
  if (!TYPES.includes(o.type)) return `type must be one of ${TYPES.join(', ')}`;
  if (!['present', 'absent'].includes(o.action ?? 'present')) return 'action must be present or absent';
  if (!inRange(o.location?.latitude, -90, 90)) return 'invalid latitude';
  if (!inRange(o.location?.longitude, -180, 180)) return 'invalid longitude';
  if (!inRange(o.confidence, 0, 1)) return 'confidence must be between 0 and 1';
  const at = typeof o.captured_at === 'string' ? Date.parse(o.captured_at) : NaN;
  if (Number.isNaN(at)) return 'invalid captured_at';
  if (at > now + MAX_FUTURE_MS) return 'captured_at is in the future';
  if (at < now - MAX_AGE_MS) return 'captured_at is older than 7 days';
  return null;
}
