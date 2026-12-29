export const toFeature = (r) => ({
  feature_id: r.feature_id,
  type: r.type,
  latitude: r.latitude,
  longitude: r.longitude,
  confidence: Number(r.confidence.toFixed(4)),
  status: r.status,
  version: r.version,
  expires_at: r.expires_at,
  updated_at: r.updated_at,
});

export const FEATURE_COLUMNS = `feature_id, type, ST_Y(geom::geometry) AS latitude,
  ST_X(geom::geometry) AS longitude, confidence, status, version, epoch_at,
  last_present_at, expires_at, updated_at`;

export async function recordChange(db, row, changeType) {
  // Held until commit, so change_id order equals commit order and /changes?since= never skips.
  await db.query('SELECT pg_advisory_xact_lock(727002)');
  const feature = toFeature(row);
  const { rows } = await db.query(
    `INSERT INTO map_changes (feature_id, previous_version, new_version, change_type, snapshot)
     VALUES ($1,$2,$3,$4,$5) RETURNING change_id, changed_at`,
    [row.feature_id, row.version - 1, row.version, changeType, feature]);
  return { change_id: Number(rows[0].change_id), change_type: changeType,
    changed_at: rows[0].changed_at, feature };
}
