import { migrate } from './config/migrate.js';
import { pool } from './config/db.js';
import { createRedis } from './config/redis.js';
import { startWorker } from './workers/consumer.js';

await migrate();
const redis = createRedis();
const blocking = createRedis();
const stop = await startWorker({ redis, blocking });
console.log('worker running');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await stop();
    redis.disconnect();
    blocking.disconnect();
    await pool.end();
    process.exit(0);
  });
}
