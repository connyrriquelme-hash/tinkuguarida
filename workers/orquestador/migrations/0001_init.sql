-- TinkuAula D1 Schema (Ética Escolar y Doctoral: CERO PII, cero nombres, cero RUT)

CREATE TABLE IF NOT EXISTS sessions (
  sala_id TEXT PRIMARY KEY,
  nivel TEXT NOT NULL,
  area_id TEXT NOT NULL,
  mission_id TEXT NOT NULL,
  udl_mode TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS enactment_events (
  event_id TEXT PRIMARY KEY,
  sala_id TEXT NOT NULL,
  nivel TEXT NOT NULL,
  area_id TEXT NOT NULL,
  mission_id TEXT NOT NULL,
  mesa_id TEXT,
  actor TEXT NOT NULL,
  event_type TEXT NOT NULL,
  udl_mode TEXT NOT NULL,
  marker_id INTEGER,
  label TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL DEFAULT 0,
  offline_queued INTEGER NOT NULL DEFAULT 0,
  timestamp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enactment_sala_ts
  ON enactment_events (sala_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_enactment_nivel_area
  ON enactment_events (nivel, area_id);

CREATE INDEX IF NOT EXISTS idx_enactment_mesa
  ON enactment_events (mesa_id);

CREATE TABLE IF NOT EXISTS udl_transitions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sala_id TEXT NOT NULL,
  from_mode TEXT NOT NULL,
  to_mode TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  timestamp INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS artifacts_meta (
  artifact_key TEXT PRIMARY KEY,
  sala_id TEXT NOT NULL,
  nivel TEXT NOT NULL,
  area_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
