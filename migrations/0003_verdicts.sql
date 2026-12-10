CREATE TABLE verdicts (
  kaek TEXT PRIMARY KEY,
  verdict TEXT CHECK (verdict IN ('yes', 'maybe', 'no'))
);
