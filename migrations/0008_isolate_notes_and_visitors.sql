ALTER TABLE maps ADD COLUMN next_seq INTEGER NOT NULL DEFAULT 0;
UPDATE maps SET next_seq = COALESCE((SELECT MAX(seq) FROM notes WHERE notes.map_id = maps.id), 0);

CREATE TABLE notes_new (
  id TEXT NOT NULL,
  map_id TEXT NOT NULL REFERENCES maps (id) ON DELETE CASCADE,
  kaek TEXT,
  lat REAL,
  lng REAL,
  text TEXT NOT NULL,
  visitor TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  deleted_at INTEGER,
  photos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (map_id, id),
  UNIQUE (map_id, seq)
);
INSERT INTO notes_new (id, map_id, kaek, lat, lng, text, visitor, updated_at, seq, deleted_at, photos)
SELECT id, map_id, kaek, lat, lng, text, visitor, updated_at, seq, deleted_at, photos FROM notes WHERE map_id IS NOT NULL;
DROP TABLE notes;
ALTER TABLE notes_new RENAME TO notes;

CREATE TABLE visitors_new (
  map_id TEXT NOT NULL REFERENCES maps (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  PRIMARY KEY (map_id, id)
);
INSERT OR IGNORE INTO visitors_new (map_id, id, name)
SELECT DISTINCT notes.map_id, visitors.id, visitors.name FROM notes JOIN visitors ON visitors.id = notes.visitor;
INSERT OR IGNORE INTO visitors_new (map_id, id, name)
SELECT DISTINCT verdicts.map_id, visitors.id, visitors.name FROM verdicts JOIN visitors ON visitors.id = verdicts.visitor;
DROP TABLE visitors;
ALTER TABLE visitors_new RENAME TO visitors;
