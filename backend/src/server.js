import { createServer } from 'node:http';
import { config } from './config/index.js';
import { migrate } from './config/migrate.js';
import { pool } from './config/db.js';
import { createRedis } from './config/redis.js';
import { createApp } from './app.js';
import { attachGateway } from './services/gateway.js';

await migrate();
const redis = createRedis();
const subscriber = createRedis();
const server = createServer(createApp(redis));
const closeGateway = await attachGateway(server, subscriber);
server.listen(config.port, () => console.log(`api on :${config.port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    closeGateway();
    server.close(async () => {
      redis.disconnect();
      subscriber.disconnect();
      await pool.end();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
