# Design decisions

| Problem | Decision | Why |
|---|---|---|
| Observation vs. feature | Separate tables | A report is a claim; a feature is what the platform trusts |
| Duplicate uploads | Primary key `(vehicle_id, observation_id)` | Retries are safe, and vehicles cannot collide with each other |
| Duplicate events | Worker only acts on `pending` rows, under a row lock | Redis delivers at least once |
| Stored but not published | Sweeper republishes old `pending` rows | Covers a crash or Redis outage between the two writes |
| Concurrent first reports | Advisory lock per type | Stops two workers creating the same feature |
| Trust | At least 2 vehicles and noisy-OR confidence of 0.8 or more | Repeats from one vehicle add nothing |
| Repairs | 2 vehicles reporting `absent` after the latest sighting | One noisy report cannot remove a feature |
| Delayed data | Decisions use `captured_at` | Old reports do not override newer ones |
| Closures | Expire 6 h after the last sighting | Temporary by nature |
| History | Append-only table enforced by a trigger | Audit and resync |
| Change cursor | History inserts are serialised | A client never skips a change that commits late |

## Scaling limits

- Matching is serialised per observation type, and history writes are serialised globally.
  Next step: partition the stream by geographic cell, one consumer per partition, and lock per cell.
  Matching across cell borders needs care.
- Each decision reads at most the latest 200 reports on a feature.
- `observations` grows without bound; partition it by time and archive old data.
- Redis pub/sub does not replay, so clients resync through `/map/changes`.
- Moving to Kafka changes `streams/` and `workers/consumer.js`.

## Trust and security limits

- Two colluding or faulty vehicles can create or remove a feature. Anyone holding the
  registration key can register many. Real deployments need per-device certificates and vehicle reputation.
- Vehicle confidence is taken from the client, discounted by 10%.
- TLS must be terminated in front of the API. Compose binds to localhost only.
- There is no rate limit on uploads yet.

## Assumptions

10,000 vehicles, uploads every 5-10 s, eventual consistency, Bengaluru first, 99.9% availability
as a design objective (not measured). These are prototype assumptions, not supplied requirements.
