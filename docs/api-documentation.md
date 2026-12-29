# API

Interactive version: `/docs` on the API server.

| Method | Path | Auth |
|---|---|---|
| POST | `/api/vehicles` | `X-Registration-Key` |
| POST | `/api/auth/token` | vehicle ID and secret |
| POST | `/api/auth/dashboard` | password |
| POST | `/api/observations` | vehicle |
| GET | `/api/map/features?bbox=minLng,minLat,maxLng,maxLat` | vehicle, dashboard |
| GET | `/api/map/changes?since=0` | vehicle, dashboard |
| GET | `/api/map/features/:id/history` | dashboard |
| GET | `/api/stats`, `/api/vehicles/positions` | dashboard |

## Upload

```json
{ "observations": [ {
  "observation_id": "obs_1001",
  "type": "pothole",
  "action": "present",
  "location": { "latitude": 12.9716, "longitude": 77.5946 },
  "captured_at": "<ISO 8601, within the last 7 days>",
  "confidence": 0.92
} ] }
```

`type`: `pothole`, `road_closure`, `traffic_sign`, `road_geometry`. Use `action: "absent"` to report a repair or removal.
The vehicle ID comes from the token. Response: `{ "accepted": 1, "duplicates": 0, "rejected": [] }`.

## WebSocket `/ws`

Send within 5 seconds: `{ "type": "subscribe", "token": "<jwt>", "bbox": [77.45, 12.85, 77.75, 13.1] }`.
Changes arrive as `{ "type": "map_change", "change_id", "change_type", "changed_at", "feature" }`.
Apply a change only if its `feature.version` is newer than the one you hold.
