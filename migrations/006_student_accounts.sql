CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS student_sessions (
  token_hash TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_student_sessions_expiry
ON student_sessions(expires_at);

CREATE INDEX IF NOT EXISTS idx_student_sessions_owner
ON student_sessions(student_id);

CREATE TABLE IF NOT EXISTS student_preferences (
  student_id TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  preferences TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS student_login_limits (
  client_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(client_hash,window_start)
);

CREATE TABLE IF NOT EXISTS student_challenges (
  nonce_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_student_challenges_expiry
ON student_challenges(expires_at);

ALTER TABLE submissions ADD COLUMN student_id TEXT
REFERENCES students(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_student
ON submissions(student_id);
