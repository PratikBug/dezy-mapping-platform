import { Router } from 'express';
import { pool } from '../../config/db.js';
import { requireRole } from '../../middleware/auth.js';
import { publishObservations } from '../../streams/stream.js';
import { validate } from './validate.js';

export function observationRoutes(redis) {
  const router = Router();

  router.post('/observations', requireRole('vehicle'), async (req, res) => {
    const batch = req.body?.observations ?? [req.body];
    if (!Array.isArray(batch) || !batch.length || batch.length > 500) {
      return res.status(400).json({ error: 'send 1 to 500 observations' });
    }
    const vehicleId = req.user.sub; // identity comes from the token, never the payload
    const active = await pool.query(
      `UPDATE vehicles SET last_seen=now() WHERE vehicle_id=$1 AND status='active'`, [vehicleId]);
    if (!active.rowCount) return res.status(403).json({ error: 'vehicle not active' });

    const rejected = [];
    const valid = new Map();
    batch.forEach((o, index) => {
      const error = validate(o);
      if (error) rejected.push({ index, observation_id: o?.observation_id, error });
      else valid.set(o.observation_id, o);
    });

    let accepted = [];
    if (valid.size) {
      const rows = [...valid.values()].map((o) => ({
        id: o.observation_id, type: o.type, action: o.action ?? 'present',
        lat: o.location.latitude, lng: o.location.longitude,
        captured_at: o.captured_at, confidence: o.confidence,
      }));
      const result = await pool.query(
        `INSERT INTO observations
           (vehicle_id, observation_id, type, action, geom, captured_at, confidence)
         SELECT $1, id, type, action, ST_MakePoint(lng,lat)::geography, captured_at, confidence
         FROM jsonb_to_recordset($2::jsonb) AS x(id text, type text, action text,
           lat float8, lng float8, captured_at timestamptz, confidence float8)
         ON CONFLICT DO NOTHING RETURNING observation_id`,
        [vehicleId, JSON.stringify(rows)]);
      accepted = result.rows.map((r) => r.observation_id);
      try {
        await publishObservations(redis, accepted.map((observationId) => ({ vehicleId, observationId })));
      } catch (e) {
        // Already durable; the worker's sweeper will publish it.
        console.error('publish deferred', e.message);
      }
    }
    res.status(202).json({ accepted: accepted.length, duplicates: valid.size - accepted.length, rejected });
  });

  return router;
}
