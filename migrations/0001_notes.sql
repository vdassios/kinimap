CREATE TABLE notes (
  id TEXT PRIMARY KEY,
  kaek TEXT,
  lat REAL,
  lng REAL,
  text TEXT NOT NULL,
  visitor TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
