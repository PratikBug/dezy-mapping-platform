import { Router } from 'express';
import { pool } from '../../config/db.js';
import { requireRole } from '../../middleware/auth.js';
import { FEATURE_COLUMNS, toFeature } from '../map-history/history.js';
import { parseBbox } from '../../services/geo.js';

export const mapRoutes = Router();
const reader = requireRole('vehicle', 'dashboard');

mapRoutes.get('/map/features', reader, async (req, res) => {
  const bbox = parseBbox(String(req.query.bbox ?? '').split(',').map(Number));
  if (!bbox) return res.status(400).json({ error: 'bbox=minLng,minLat,maxLng,maxLat required' });
  // Read the cursor first: replaying a change is harmless, missing one is not.
  const head = await pool.query('SELECT COALESCE(max(change_id),0) AS c FROM map_changes');
  const { rows } = await pool.query(
    `SELECT ${FEATURE_COLUMNS} FROM map_features
     WHERE status='active' AND (expires_at IS NULL OR expires_at > now())
       AND geom && ST_MakeEnvelope($1,$2,$3,$4,4326)::geography
       AND ST_Intersects(geom::geometry, ST_MakeEnvelope($1,$2,$3,$4,4326))
     LIMIT 5000`, bbox);
  res.json({ cursor: Number(head.rows[0].c), truncated: rows.length === 5000, features: rows.map(toFeature) });
});

mapRoutes.get('/map/changes', reader, async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isSafeInteger(since) || since < 0) return res.status(400).json({ error: 'invalid since' });
  const { rows } = await pool.query(
    `SELECT change_id, change_type, changed_at, snapshot AS feature FROM map_changes
     WHERE change_id > $1 ORDER BY change_id LIMIT 500`, [since]);
  const changes = rows.map((r) => ({ ...r, change_id: Number(r.change_id) }));
  res.json({ cursor: changes.at(-1)?.change_id ?? since, changes });
});

mapRoutes.get('/map/features/:id/history', requireRole('dashboard'), async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(400).json({ error: 'invalid id' });
  const { rows } = await pool.query(
    `SELECT change_id, previous_version, new_version, change_type, changed_at, snapshot
     FROM map_changes WHERE feature_id=$1 ORDER BY change_id`, [req.params.id]);
  res.json({ history: rows });
});

mapRoutes.get('/stats', requireRole('dashboard'), async (_req, res) => {
  const { rows } = await pool.query(`SELECT
    (SELECT count(*)::int FROM vehicles WHERE last_seen > now() - interval '5 minutes') AS vehicles_online,
    (SELECT count(*)::int FROM observations) AS observations,
    (SELECT count(*)::int FROM observations WHERE status='pending') AS pending,
    (SELECT count(*)::int FROM observations WHERE status='failed') AS failed,
    (SELECT count(*)::int FROM map_features WHERE status='active') AS active_features`);
  res.json(rows[0]);
});

mapRoutes.get('/vehicles/positions', requireRole('dashboard'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT DISTINCT ON (vehicle_id) vehicle_id, ST_Y(geom::geometry) AS latitude,
            ST_X(geom::geometry) AS longitude, captured_at
     FROM observations WHERE received_at > now() - interval '5 minutes'
     ORDER BY vehicle_id, captured_at DESC LIMIT 2000`);
  res.json({ vehicles: rows });
});
