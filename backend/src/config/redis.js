import Redis from 'ioredis';
import { config } from './index.js';

export function createRedis() {
  const client = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  client.on('error', (e) => console.error('redis error', e.message));
  return client;
}
