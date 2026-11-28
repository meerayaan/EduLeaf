ALTER TABLE submissions ADD COLUMN file_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_material_fingerprint
ON submissions (
  batch,
  semester,
  category,
  subject,
  material_type,
  file_hash
)
WHERE file_hash IS NOT NULL;
