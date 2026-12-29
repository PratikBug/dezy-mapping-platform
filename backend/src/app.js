import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/index.js';
import { pool } from './config/db.js';
import { openapi } from './config/openapi.js';
import { vehicleRoutes } from './modules/vehicles/routes.js';
import { observationRoutes } from './modules/observations/routes.js';
import { mapRoutes } from './modules/map-features/routes.js';

export function createApp(redis) {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '256kb' }));
  app.get('/health', async (_req, res) => {
    try {
      await Promise.all([pool.query('SELECT 1'), redis.status === 'ready' ? redis.ping() : Promise.reject()]);
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  app.use('/api', vehicleRoutes, observationRoutes(redis), mapRoutes);
  app.use((err, _req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'internal error' : err.message });
  });
  return app;
}
