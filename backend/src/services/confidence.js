import { MIN_VEHICLES, MIN_CONFIDENCE, SENSOR_TRUST } from './rules.js';

// Noisy-OR over independent vehicles: 1 - product of each vehicle's chance of being wrong.
export function combinedConfidence(values) {
  return 1 - values.reduce((p, c) => p * (1 - c * SENSOR_TRUST), 1);
}

/**
 * Pure decision function. `reports` are all reports on a feature newer than its epoch,
 * in any order. Each vehicle counts once, so repeating a report adds no confidence.
 */
export function evaluate(reports) {
  const present = new Map();
  let lastPresent = null;
  for (const r of reports) {
    if (r.action !== 'present') continue;
    present.set(r.vehicleId, Math.max(present.get(r.vehicleId) ?? 0, r.confidence));
    if (!lastPresent || r.capturedAt > lastPresent) lastPresent = r.capturedAt;
  }
  // Only "it's gone" reports newer than the latest sighting count against the feature.
  const absent = new Set();
  let lastAbsent = null;
  for (const r of reports) {
    if (r.action !== 'absent' || (lastPresent && r.capturedAt <= lastPresent)) continue;
    absent.add(r.vehicleId);
    if (!lastAbsent || r.capturedAt > lastAbsent) lastAbsent = r.capturedAt;
  }
  const confidence = combinedConfidence([...present.values()]);
  const gone = absent.size >= MIN_VEHICLES;
  return {
    confidence,
    trusted: !gone && present.size >= MIN_VEHICLES && confidence >= MIN_CONFIDENCE,
    gone,
    lastPresent,
    lastAbsent,
  };
}
