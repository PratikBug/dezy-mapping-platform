import { Router } from 'express';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { config } from '../../config/index.js';
import { pool } from '../../config/db.js';
import { sign } from '../../middleware/auth.js';

// Secrets are 256-bit random values, so a fast hash is sufficient (unlike passwords).
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
export const ID = /^[A-Za-z0-9_-]{1,64}$/;

export const vehicleRoutes = Router();

vehicleRoutes.post('/vehicles', async (req, res) => {
  if (!same(req.headers['x-registration-key'] ?? '', config.registrationKey)) {
    return res.status(401).json({ error: 'invalid registration key' });
  }
  const id = req.body?.vehicle_id;
  if (typeof id !== 'string' || !ID.test(id)) return res.status(400).json({ error: 'invalid vehicle_id' });
  const secret = randomBytes(32).toString('hex');
  const { rowCount } = await pool.query(
    'INSERT INTO vehicles (vehicle_id, secret_hash) VALUES ($1,$2) ON CONFLICT DO NOTHING',
    [id, hash(secret)]);
  if (!rowCount) return res.status(409).json({ error: 'vehicle already registered' });
  res.status(201).json({ vehicle_id: id, secret });
});

vehicleRoutes.post('/auth/token', async (req, res) => {
  const { vehicle_id: id, secret } = req.body ?? {};
  const { rows } = await pool.query(
    `SELECT secret_hash FROM vehicles WHERE vehicle_id=$1 AND status='active'`, [String(id)]);
  if (!rows[0] || !same(hash(secret), rows[0].secret_hash)) {
    return res.status(401).json({ error: 'invalid credentials' });
  }
  res.json({ token: sign(id, 'vehicle'), expires_in: 3600 });
});

vehicleRoutes.post('/auth/dashboard',
  rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: true, legacyHeaders: false }),
  (req, res) => {
    if (!same(req.body?.password ?? '', config.dashboardPassword)) {
      return res.status(401).json({ error: 'invalid password' });
    }
    res.json({ token: sign('dashboard', 'dashboard'), expires_in: 3600 });
  });
