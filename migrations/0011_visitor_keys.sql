CREATE TABLE visitor_keys (
  map_id TEXT NOT NULL REFERENCES maps (id) ON DELETE CASCADE,
  visitor TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  PRIMARY KEY (map_id, visitor)
);
