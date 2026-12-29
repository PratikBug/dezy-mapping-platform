import { config } from '../config/index.js';

// The only file that knows about the broker; swap this out to move to Kafka.
export async function publishObservations(redis, items) {
  if (!items.length) return;
  const pipeline = redis.pipeline();
  for (const { vehicleId, observationId } of items) {
    pipeline.xadd(config.stream, 'MAXLEN', '~', 1_000_000, '*', 'v', vehicleId, 'o', observationId);
  }
  const failed = (await pipeline.exec()).find(([err]) => err);
  if (failed) throw failed[0];
}

export async function ensureGroup(redis) {
  try {
    await redis.xgroup('CREATE', config.stream, config.group, '0', 'MKSTREAM');
  } catch (e) {
    if (!e.message.includes('BUSYGROUP')) throw e;
  }
}
