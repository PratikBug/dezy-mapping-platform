# Dezy Mapping Platform

A prototype of crowdsourced road mapping: vehicles report what they see, the backend
corroborates reports from independent vehicles, and trusted changes are pushed to
subscribers in near real time.

**Stack:** Node.js, Express, PostgreSQL + PostGIS, Redis Streams, WebSockets, React, MapLibre GL, JWT, Docker, Swagger.

## Run with Docker

```bash
cp .env.example .env      # change the secrets
docker compose up --build
```

- Dashboard: http://localhost:8080 (password: `DASHBOARD_PASSWORD`)
- API docs: http://localhost:3000/docs

Then drive simulated vehicles (Node 20+):

```bash
node scripts/simulate.js
```

## Run without Docker

Needs PostgreSQL with PostGIS and Redis. The database user must be allowed to create the `postgis` extension.

```bash
cd backend && npm ci
export DATABASE_URL=postgres://dezy:dezy@localhost:5432/dezy
npm start          # API and WebSocket gateway on :3000
npm run worker     # second terminal
cd ../frontend && npm ci && npm run dev     # third terminal, http://localhost:5173
```

## Tests

```bash
cd backend
npm test                      # unit tests
RUN_INTEGRATION=1 npm test    # also end to end; WIPES the database in DATABASE_URL
```

## Measured performance

`node scripts/load-test.js` (`TOTAL=10000`), everything on one 2-core machine, pothole reports only:

| Workers | Ingested per second | Fully processed per second |
|---|---|---|
| 1 | ~21,000 | ~550 |
| 3 | ~17,000 | ~595 |

The design assumption of 10,000 vehicles uploading every 5-10 s means 1,000-2,000 observations/s.
**Processing does not meet that yet**: at that rate the queue would grow. See
[scaling](docs/design-decisions.md#scaling-limits).

## Status

Verified: the tests (locally and in CI, which also builds the dashboard), plus the load test and the dashboard with simulated vehicles, run natively.
Not yet verified: `docker compose up` (images could not be pulled where this was built).

## Docs

- [Architecture](docs/architecture.md)
- [API](docs/api-documentation.md)
- [Design decisions](docs/design-decisions.md)
