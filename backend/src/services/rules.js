// Tunable trust rules, one row per observation type.
export const RULES = {
  pothole:       { radiusM: 12, ttlMs: null },
  road_closure:  { radiusM: 40, ttlMs: 6 * 3600_000 },
  traffic_sign:  { radiusM: 15, ttlMs: null },
  road_geometry: { radiusM: 30, ttlMs: null },
};
export const TYPES = Object.keys(RULES);
export const MIN_VEHICLES = 2;
export const MIN_CONFIDENCE = 0.8;
export const SENSOR_TRUST = 0.9; // no single detection is treated as certain
