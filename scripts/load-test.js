// Measures ingestion and end-to-end processing throughput against a running stack.
import { randomUUID } from 'node:crypto';
import { VehicleClient } from './vehicle-client.js';

const api = process.env.API_URL || 'http://localhost:3000';
const registrationKey = process.env.REGISTRATION_KEY || 'dev-registration-key';
const password = process.env.DASHBOARD_PASSWORD || 'dev-dashboard';
const total = Number(process.env.TOTAL || 5000);
const vehicles = 20;

const { token } = await (await fetch(`${api}/api/auth/dashboard`, { method: 'POST',
  headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password }) })).json();
const stats = async () => (await fetch(`${api}/api/stats`, { headers: { authorization: `Bearer ${token}` } })).json();

const run = Date.now().toString(36);
const fleet = await Promise.all(Array.from({ length: vehicles }, async (_, i) => {
  const v = new VehicleClient({ api, vehicleId: `load_${run}_${i}`, registrationKey, dir: '.vehicle-data/load' });
  await v.init();
  for (let n = 0; n < total / vehicles; n++) {
    v.queue.push({ observation_id: randomUUID(), type: 'pothole', confidence: 0.9,
      captured_at: new Date().toISOString(),
      location: { latitude: 12.9 + Math.floor(Math.random() * 40) * 0.001,
        longitude: 77.55 + Math.floor(Math.random() * 40) * 0.001 } });
  }
  return v;
}));

const start = Date.now();
const ok = await Promise.all(fleet.map((v) => v.flush()));
const ingested = (Date.now() - start) / 1000;
if (ok.includes(false)) throw new Error('some uploads failed');
while ((await stats()).pending > 0) await new Promise((r) => setTimeout(r, 500));
const done = (Date.now() - start) / 1000;
console.log({ observations: total, ingest_per_sec: Math.round(total / ingested),
  processed_per_sec: Math.round(total / done), seconds: done });
