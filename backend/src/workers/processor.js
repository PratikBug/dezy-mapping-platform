import { transaction } from '../config/db.js';
import { RULES, TYPES } from '../services/rules.js';
import { evaluate } from '../services/confidence.js';
import { FEATURE_COLUMNS, recordChange } from '../modules/map-history/history.js';

/** Idempotent: a redelivered event finds status != 'pending' and does nothing. */
export async function processObservation(vehicleId, observationId) {
  return transaction(async (db) => {
    const found = await db.query(
      `SELECT type, action, captured_at, status,
              ST_Y(geom::geometry) AS lat, ST_X(geom::geometry) AS lng
       FROM observations WHERE vehicle_id=$1 AND observation_id=$2 FOR UPDATE`,
      [vehicleId, observationId]);
    const obs = found.rows[0];
    if (!obs || obs.status !== 'pending') return null;

    // Serialise matching per type so two workers cannot create the same feature twice.
    await db.query('SELECT pg_advisory_xact_lock(727100, $1)', [TYPES.indexOf(obs.type)]);
    const rule = RULES[obs.type];

    // Find, then lock by primary key. Locking inside the distance-ordered (KNN) scan fails on
    // some PostgreSQL builds with "attempted to lock invisible tuple".
    const nearest = await db.query(
      `SELECT feature_id FROM map_features
       WHERE type=$1 AND ST_DWithin(geom, ST_MakePoint($2,$3)::geography, $4)
       ORDER BY geom <-> ST_MakePoint($2,$3)::geography LIMIT 1`,
      [obs.type, obs.lng, obs.lat, rule.radiusM]);
    const match = await db.query(
      `SELECT ${FEATURE_COLUMNS} FROM map_features WHERE feature_id=$1 FOR UPDATE`,
      [nearest.rows[0]?.feature_id ?? null]);
    let feature = match.rows[0];

    if (!feature) {
      if (obs.action === 'absent') {
        await setObservation(db, vehicleId, observationId, 'unmatched', null);
        return null;
      }
      const created = await db.query(
        `INSERT INTO map_features (type, geom) VALUES ($1, ST_MakePoint($2,$3)::geography)
         RETURNING ${FEATURE_COLUMNS}`, [obs.type, obs.lng, obs.lat]);
      feature = created.rows[0];
    }
    await setObservation(db, vehicleId, observationId, 'processed', feature.feature_id);

    const { rows } = await db.query(
      `SELECT o.vehicle_id AS "vehicleId", o.action, o.confidence, o.captured_at AS "capturedAt"
       FROM observations o JOIN map_features f USING (feature_id)
       WHERE o.feature_id=$1 AND o.captured_at > f.epoch_at
       ORDER BY o.captured_at DESC LIMIT 200`, [feature.feature_id]); // bounded cost on busy features
    const verdict = evaluate(rows);

    let status = feature.status;
    let changeType = null;
    let epoch = null;
    const expiresAt = rule.ttlMs && verdict.lastPresent
      ? new Date(verdict.lastPresent.getTime() + rule.ttlMs) : null;
    const live = !expiresAt || expiresAt > new Date();

    if (verdict.gone && (status === 'active' || status === 'candidate')) {
      changeType = status === 'active' ? 'resolved' : null; // nobody was told about candidates
      status = 'resolved';
      epoch = verdict.lastAbsent; // a recurrence needs fresh evidence
    } else if (verdict.trusted && live && status !== 'active') {
      changeType = feature.version === 0 ? 'created' : 'reactivated';
      status = 'active';
    }

    // Position is the mean of the sightings in the current epoch.
    const moved = await db.query(
      `SELECT ST_Y(c) AS latitude, ST_X(c) AS longitude,
              ST_Distance(c::geography, $2::geography) AS metres
       FROM (SELECT ST_Centroid(ST_Collect(o.geom::geometry)) AS c
             FROM observations o JOIN map_features f USING (feature_id)
             WHERE o.feature_id=$1 AND o.action='present' AND o.captured_at > f.epoch_at) s
       WHERE c IS NOT NULL`,
      [feature.feature_id, `SRID=4326;POINT(${feature.longitude} ${feature.latitude})`]);
    const position = obs.action === 'present' ? moved.rows[0] : null;

    if (!changeType && status === 'active' && obs.action === 'present' &&
        (Math.abs(verdict.confidence - feature.confidence) >= 0.01 || position?.metres >= 1)) {
      changeType = 'updated';
    }

    // Keep the last confidence once sightings are outweighed, rather than resetting to zero.
    const confidence = status === 'resolved' ? feature.confidence : verdict.confidence;
    const updated = await db.query(
      `UPDATE map_features SET status=$2, confidence=$3,
         geom=ST_MakePoint($4,$5)::geography,
         version = version + $6::int,
         epoch_at = COALESCE($7, epoch_at),
         last_present_at = COALESCE($8, last_present_at),
         expires_at = COALESCE($9, expires_at),
         updated_at = now()
       WHERE feature_id=$1 RETURNING ${FEATURE_COLUMNS}`,
      [feature.feature_id, status, confidence,
       position?.longitude ?? feature.longitude, position?.latitude ?? feature.latitude,
       changeType ? 1 : 0, epoch, verdict.lastPresent, expiresAt]);

    return changeType ? recordChange(db, updated.rows[0], changeType) : null;
  });
}

function setObservation(db, vehicleId, observationId, status, featureId) {
  return db.query(
    `UPDATE observations SET status=$3, feature_id=$4
     WHERE vehicle_id=$1 AND observation_id=$2`,
    [vehicleId, observationId, status, featureId]);
}

export async function expireFeatures() {
  return transaction(async (db) => {
    const { rows } = await db.query(
      `UPDATE map_features SET status='expired', version=version+1, epoch_at=expires_at, updated_at=now()
       WHERE feature_id IN (SELECT feature_id FROM map_features
         WHERE status='active' AND expires_at <= now() FOR UPDATE SKIP LOCKED LIMIT 100)
       RETURNING ${FEATURE_COLUMNS}`);
    const changes = [];
    for (const row of rows) changes.push(await recordChange(db, row, 'expired'));
    return changes;
  });
}
