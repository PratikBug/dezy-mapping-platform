CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE vehicles (
  vehicle_id   text PRIMARY KEY,
  secret_hash  text NOT NULL,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  last_seen    timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE map_features (
  feature_id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type            text NOT NULL,
  geom            geography(Point,4326) NOT NULL,
  confidence      double precision NOT NULL DEFAULT 0,
  status          text NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','active','resolved','expired')),
  version         integer NOT NULL DEFAULT 0,
  epoch_at        timestamptz NOT NULL DEFAULT '-infinity',  -- evidence at or before this is ignored
  last_present_at timestamptz,
  expires_at      timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX map_features_geom_idx ON map_features USING gist (geom);
CREATE INDEX map_features_expiry_idx ON map_features (expires_at) WHERE status = 'active';

CREATE TABLE observations (
  vehicle_id     text NOT NULL REFERENCES vehicles,
  observation_id text NOT NULL,
  type           text NOT NULL,
  action         text NOT NULL CHECK (action IN ('present','absent')),
  geom           geography(Point,4326) NOT NULL,
  captured_at    timestamptz NOT NULL,
  received_at    timestamptz NOT NULL DEFAULT now(),
  confidence     double precision NOT NULL,
  status         text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','unmatched','failed')),
  feature_id     uuid REFERENCES map_features,
  attempts       integer NOT NULL DEFAULT 0,
  PRIMARY KEY (vehicle_id, observation_id)
);
CREATE INDEX observations_feature_idx ON observations (feature_id, captured_at DESC);
CREATE INDEX observations_pending_idx ON observations (received_at) WHERE status = 'pending';

CREATE TABLE map_changes (
  change_id        bigserial PRIMARY KEY,
  feature_id       uuid NOT NULL REFERENCES map_features,
  previous_version integer NOT NULL,
  new_version      integer NOT NULL,
  change_type      text NOT NULL CHECK (change_type IN ('created','updated','resolved','expired','reactivated')),
  snapshot         jsonb NOT NULL,
  changed_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (feature_id, new_version)
);

CREATE FUNCTION forbid_history_edit() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'map_changes is append-only'; END $$;
CREATE TRIGGER map_changes_append_only BEFORE UPDATE OR DELETE ON map_changes
  FOR EACH ROW EXECUTE FUNCTION forbid_history_edit();
