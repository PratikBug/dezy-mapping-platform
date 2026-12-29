const env = process.env;
const prod = env.NODE_ENV === 'production';

function secret(name, devDefault) {
  if (env[name]) return env[name];
  if (prod) throw new Error(`${name} must be set in production`);
  return devDefault;
}

export const config = {
  port: Number(env.PORT || 3000),
  databaseUrl: env.DATABASE_URL || 'postgres://dezy:dezy@localhost:5432/dezy',
  redisUrl: env.REDIS_URL || 'redis://localhost:6379',
  jwtSecret: secret('JWT_SECRET', 'dev-only-jwt-secret'),
  registrationKey: secret('REGISTRATION_KEY', 'dev-registration-key'),
  dashboardPassword: secret('DASHBOARD_PASSWORD', 'dev-dashboard'),
  corsOrigin: env.CORS_ORIGIN || 'http://localhost:5173',
  stream: env.STREAM_KEY || 'observations',
  group: 'processors',
  channel: env.CHANNEL || 'map-updates',
};
