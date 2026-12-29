import { config } from '../config/index.js';
import { pool } from '../config/db.js';
import { ensureGroup, publishObservations } from '../streams/stream.js';
import { processObservation, expireFeatures } from './processor.js';

const MAX_ATTEMPTS = 5;

export async function startWorker({ redis, blocking, name = `worker-${process.pid}` }) {
  await ensureGroup(redis);
  let running = true;

  const broadcast = (change) => change && redis.publish(config.channel, JSON.stringify(change));

  async function handle([id, fields]) {
    if (!fields) return redis.xack(config.stream, config.group, id);
    const [, vehicleId, , observationId] = fields;
    try {
      await broadcast(await processObservation(vehicleId, observationId));
      await redis.xack(config.stream, config.group, id);
    } catch (e) {
      console.error('processing failed', vehicleId, observationId, e.message);
      const { rows } = await pool.query(
        `UPDATE observations SET attempts=attempts+1,
           status = CASE WHEN attempts+1 >= $3 THEN 'failed' ELSE status END
         WHERE vehicle_id=$1 AND observation_id=$2 RETURNING status`,
        [vehicleId, observationId, MAX_ATTEMPTS]);
      // Unacked entries are reclaimed later; poison messages are parked as 'failed'.
      if (rows[0]?.status === 'failed') await redis.xack(config.stream, config.group, id);
    }
  }

  async function loop() {
    while (running) {
      try {
        const [, stale] = await redis.xautoclaim(
          config.stream, config.group, name, 30_000, '0', 'COUNT', 50);
        for (const entry of stale) await handle(entry);
        const res = await blocking.xreadgroup('GROUP', config.group, name,
          'COUNT', 50, 'BLOCK', 1000, 'STREAMS', config.stream, '>');
        for (const entry of res?.[0]?.[1] ?? []) await handle(entry);
      } catch (e) {
        if (!running) break;
        if (e.message.includes('NOGROUP')) await ensureGroup(redis);
        else console.error('worker loop', e.message);
        await new Promise((r) => setTimeout(r, 1000));
      }
    }
  }

  async function sweep() {
    for (const change of await expireFeatures()) await broadcast(change);
    // Recover rows that were stored but never reached the stream (API crash or Redis outage).
    const { rows } = await pool.query(
      `SELECT vehicle_id AS "vehicleId", observation_id AS "observationId" FROM observations
       WHERE status='pending' AND received_at < now() - interval '2 minutes'
       ORDER BY received_at LIMIT 500`);
    await publishObservations(redis, rows);
  }

  const timer = setInterval(() => sweep().catch((e) => console.error('sweep', e.message)), 15_000);
  const done = loop();
  return async () => { running = false; clearInterval(timer); await done; };
}
