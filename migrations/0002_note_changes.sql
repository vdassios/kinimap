ALTER TABLE notes ADD COLUMN seq INTEGER;
ALTER TABLE notes ADD COLUMN deleted_at INTEGER;
UPDATE notes SET seq = rowid;
CREATE UNIQUE INDEX notes_seq ON notes (seq);
