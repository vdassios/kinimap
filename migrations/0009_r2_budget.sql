CREATE TABLE r2_writes (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);

CREATE INDEX notes_live_photos ON notes (map_id, photos) WHERE deleted_at IS NULL AND photos > 0;
