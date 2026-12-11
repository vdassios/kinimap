CREATE TABLE maps (
  id TEXT PRIMARY KEY,
  token_hash TEXT,
  created_at INTEGER NOT NULL
);

INSERT INTO maps (id, created_at)
SELECT lower(hex(randomblob(16))), unixepoch() * 1000
WHERE EXISTS (SELECT 1 FROM notes) OR EXISTS (SELECT 1 FROM verdicts);

ALTER TABLE notes ADD COLUMN map_id TEXT REFERENCES maps (id) ON DELETE CASCADE;
UPDATE notes SET map_id = (SELECT id FROM maps);
CREATE INDEX notes_map_seq ON notes (map_id, seq);

CREATE TABLE map_verdicts (
  map_id TEXT NOT NULL REFERENCES maps (id) ON DELETE CASCADE,
  kaek TEXT NOT NULL,
  verdict TEXT CHECK (verdict IN ('yes', 'maybe', 'no')),
  PRIMARY KEY (map_id, kaek)
);
INSERT INTO map_verdicts (map_id, kaek, verdict) SELECT (SELECT id FROM maps), kaek, verdict FROM verdicts;
DROP TABLE verdicts;
ALTER TABLE map_verdicts RENAME TO verdicts;
