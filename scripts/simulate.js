// Drives simulated vehicles around Bengaluru past a fixed set of road hazards.
import { randomUUID } from 'node:crypto';
import { VehicleClient } from './vehicle-client.js';

const api = process.env.API_URL || 'http://localhost:3000';
const registrationKey = process.env.REGISTRATION_KEY || 'dev-registration-key';
const count = Number(process.env.VEHICLES || 20);
const intervalMs = Number(process.env.INTERVAL_MS || 3000);
const run = Date.now().toString(36);

const rand = (a, b) => a + Math.random() * (b - a);
const types = ['pothole', 'pothole', 'road_closure', 'traffic_sign', 'road_geometry'];
const hazards = Array.from({ length: 25 }, (_, i) => ({
  type: types[i % types.length], latitude: 12.9716 + rand(-0.03, 0.03),
  longitude: 77.5946 + rand(-0.03, 0.03), repaired: false,
}));

const fleet = await Promise.all(Array.from({ length: count }, async (_, i) => {
  const v = new VehicleClient({ api, vehicleId: `sim_${run}_${i}`, registrationKey });
  await v.init();
  return v;
}));
console.log(`${count} vehicles running; Ctrl+C to stop`);

let tick = 0;
setInterval(async () => {
  tick++;
  if (tick % 10 === 0) {
    const h = hazards[Math.floor(rand(0, hazards.length))];
    h.repaired = !h.repaired;
  }
  await Promise.all(fleet.map(async (v) => {
    if (Math.random() > 0.3) return;
    const h = hazards[Math.floor(rand(0, hazards.length))];
    await v.report({
      observation_id: randomUUID(), type: h.type, action: h.repaired ? 'absent' : 'present',
      location: { latitude: h.latitude + rand(-0.00003, 0.00003), longitude: h.longitude + rand(-0.00003, 0.00003) },
      captured_at: new Date().toISOString(), confidence: Number(rand(0.7, 0.98).toFixed(2)),
    });
    await v.flush();
  }));
}, intervalMs);
