ALTER TABLE verdicts ADD COLUMN seq INTEGER NOT NULL DEFAULT 0;
UPDATE maps SET next_seq = next_seq + 1 WHERE id IN (SELECT map_id FROM verdicts);
UPDATE verdicts SET seq = (SELECT next_seq FROM maps WHERE maps.id = verdicts.map_id);
CREATE INDEX verdicts_map_seq ON verdicts (map_id, seq);
