const body = (properties) => ({ required: true,
  content: { 'application/json': { schema: { type: 'object', properties } } } });
const op = (summary, extra = {}) => ({ summary, responses: { 200: { description: 'OK' } }, ...extra });
const s = { type: 'string' };
const n = { type: 'number' };
const auth = [{ bearer: [] }];
const q = (name) => ({ name, in: 'query', schema: s });

export const openapi = {
  openapi: '3.0.3',
  info: { title: 'Dezy Mapping Platform', version: '1.0.0' },
  components: { securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
  paths: {
    '/api/vehicles': { post: op('Register a vehicle (returns its secret once)', {
      parameters: [{ name: 'X-Registration-Key', in: 'header', required: true, schema: s }],
      requestBody: body({ vehicle_id: s }) }) },
    '/api/auth/token': { post: op('Vehicle token', { requestBody: body({ vehicle_id: s, secret: s }) }) },
    '/api/auth/dashboard': { post: op('Dashboard token', { requestBody: body({ password: s }) }) },
    '/api/observations': { post: op('Upload up to 500 observations', { security: auth,
      requestBody: body({ observations: { type: 'array', items: { type: 'object', properties: {
        observation_id: s, type: s, action: { type: 'string', enum: ['present', 'absent'] },
        location: { type: 'object', properties: { latitude: n, longitude: n } },
        captured_at: { type: 'string', format: 'date-time' }, confidence: n } } } }) }) },
    '/api/map/features': { get: op('Active features in a region', { security: auth, parameters: [q('bbox')] }) },
    '/api/map/changes': { get: op('Changes after a cursor', { security: auth, parameters: [q('since')] }) },
    '/api/map/features/{id}/history': { get: op('Feature history', { security: auth,
      parameters: [{ name: 'id', in: 'path', required: true, schema: s }] }) },
    '/api/stats': { get: op('Pipeline statistics', { security: auth }) },
  },
};
