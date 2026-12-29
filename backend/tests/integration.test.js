// Needs real Postgres+PostGIS and Redis. It TRUNCATES tables, so it only runs when asked.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { WebSocket } from 'ws';
import { migrate } from '../src/config/migrate.js';
import { pool } from '../src/config/db.js';
import { createRedis } from '../src/config/redis.js';
import { createApp } from '../src/app.js';
import { attachGateway } from '../src/services/gateway.js';
import { startWorker } from '../src/workers/consumer.js';
import { processObservation, expireFeatures } from '../src/workers/processor.js';
import { config } from '../src/config/index.js';

const skip = !process.env.RUN_INTEGRATION && 'set RUN_INTEGRATION=1 (wipes the database)';
let server, base, redis, sub, blocking, stopWorker, closeGateway, dash;
const tokens = {};

const call = async (path, { token, body, headers } = {}) => {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }), ...headers },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const obs = (id, o = {}) => ({ observation_id: id, type: 'pothole', confidence: 0.9,
  location: { latitude: 12.9716, longitude: 77.5946 }, captured_at: new Date().toISOString(), ...o });
const send = (v, ...list) => call('/api/observations', { token: tokens[v], body: { observations: list } });
async function settle() {
  for (let i = 0; i < 100; i++) {
    const { rows } = await pool.query(`SELECT count(*)::int n FROM observations WHERE status='pending'`);
    if (!rows[0].n) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('observations never processed');
}
const features = async () =>
  (await call('/api/map/features?bbox=77.4,12.8,77.8,13.2', { token: dash })).body.features;

before(async () => {
  if (skip) return;
  await migrate();
  await pool.query('TRUNCATE map_changes, observations, map_features, vehicles RESTART IDENTITY CASCADE');
  redis = createRedis(); sub = createRedis(); blocking = createRedis();
  await redis.del(config.stream);
  server = createServer(createApp(redis));
  closeGateway = await attachGateway(server, sub);
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  stopWorker = await startWorker({ redis, blocking });
  dash = (await call('/api/auth/dashboard', { body: { password: config.dashboardPassword } })).body.token;
  for (const v of ['a', 'b', 'c', 'd']) {
    const reg = await call('/api/vehicles', { body: { vehicle_id: v },
      headers: { 'x-registration-key': config.registrationKey } });
    tokens[v] = (await call('/api/auth/token', { body: reg.body })).body.token;
  }
});

after(async () => {
  if (skip) return;
  await stopWorker(); closeGateway(); server.closeAllConnections(); server.close();
  redis.disconnect(); sub.disconnect(); blocking.disconnect(); await pool.end();
});

test('rejects unauthenticated uploads and bad registration keys', { skip }, async () => {
  assert.equal((await call('/api/observations', { body: obs('x') })).status, 401);
  assert.equal((await call('/api/vehicles', { body: { vehicle_id: 'z' } })).status, 401);
});

test('report, corroborate, broadcast, repair', { skip }, async () => {
  const events = [];
  const ws = new WebSocket(base.replace('http', 'ws') + '/ws');
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ type: 'subscribe', token: dash, bbox: [77.4, 12.8, 77.8, 13.2] }));
  ws.on('message', (m) => events.push(JSON.parse(m)));

  await send('a', obs('p1'));
  await settle();
  assert.equal((await features()).length, 0, 'single report is not trusted');

  assert.equal((await send('a', obs('p1'))).body.duplicates, 1);
  await send('b', obs('p2', { location: { latitude: 12.97163, longitude: 77.59462 } }));
  await settle();
  let list = await features();
  assert.equal(list.length, 1, 'two vehicles, one feature');
  assert.equal(list[0].version, 1);

  assert.equal(await processObservation('b', 'p2'), null, 'redelivery is a no-op');

  await send('c', obs('r1', { action: 'absent' }));
  await settle();
  assert.equal((await features()).length, 1, 'one repair report is not enough');
  await send('d', obs('r2', { action: 'absent' }));
  await settle();
  assert.equal((await features()).length, 0);

  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(events.filter((e) => e.type === 'map_change').map((e) => e.change_type), ['created', 'resolved']);
  const sync = (await call('/api/map/changes?since=0', { token: tokens.a })).body;
  assert.equal(sync.changes.length, 2);
  ws.close();
});

test('concurrent reports of a new spot create one feature', { skip }, async () => {
  const at = { latitude: 13.01, longitude: 77.61 };
  await Promise.all(['a', 'b', 'c', 'd'].map((v) => pool.query(
    `INSERT INTO observations (vehicle_id, observation_id, type, action, geom, captured_at, confidence)
     VALUES ($1,'cc','traffic_sign','present',ST_MakePoint($2,$3)::geography, now(), 0.9)`,
    [v, at.longitude, at.latitude])));
  await Promise.all(['a', 'b', 'c', 'd'].map((v) => processObservation(v, 'cc')));
  const { rows } = await pool.query(`SELECT count(*)::int n FROM map_features WHERE type='traffic_sign'`);
  assert.equal(rows[0].n, 1);
});

test('closures expire', { skip }, async () => {
  const at = { type: 'road_closure', location: { latitude: 12.99, longitude: 77.6 } };
  await send('a', obs('k1', at));
  await send('b', obs('k2', at));
  await settle();
  await pool.query(`UPDATE map_features SET expires_at = now() - interval '1 second' WHERE type='road_closure'`);
  const changes = await expireFeatures();
  assert.equal(changes[0].change_type, 'expired');
});

test('history cannot be rewritten', { skip }, async () => {
  await assert.rejects(pool.query('DELETE FROM map_changes'), /append-only/);
});
