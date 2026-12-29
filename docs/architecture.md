# Architecture

```mermaid
flowchart LR
  V[Vehicles] -->|HTTPS batch| API[API: auth, validation, ingestion]
  API --> OBS[(observations)]
  API --> S[[Redis Stream]]
  S --> W[Workers: match, correlate, decide]
  W --> MAP[(map_features + map_changes)]
  W --> P[[Redis pub/sub]]
  P --> GW[WebSocket gateway]
  GW --> SUB[Subscribed clients]
  MAP --> RAPI[Regional map API] --> SUB
```

## Event flow

1. A vehicle queues observations locally and uploads them in batches.
2. The API authenticates, validates and stores them, then appends their IDs to the stream. It replies `202`.
3. A worker matches each observation to a nearby feature of the same type, or creates a candidate.
4. The confidence engine evaluates the reports on that feature.
5. State changes are written with a history entry in one transaction.
6. After commit the change is published and sent to clients subscribed to that area.
7. A client that was offline calls `/api/map/changes?since=<cursor>` to catch up.

## Feature lifecycle

`candidate` (not broadcast) → `active` → `resolved` or `expired`. Fresh evidence can reactivate it.

## Modules

`backend/src/modules` holds the HTTP routes, `workers` the processing, `streams` the broker adapter,
`services` the pure rules and the WebSocket gateway.
