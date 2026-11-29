CREATE TABLE IF NOT EXISTS community_requests (
 id TEXT PRIMARY KEY,
 owner_hash TEXT NOT NULL,
 student_id TEXT REFERENCES students(id) ON DELETE SET NULL,
 kind TEXT NOT NULL CHECK(kind IN ('request','issue')),
 batch TEXT NOT NULL DEFAULT '',
 semester TEXT NOT NULL DEFAULT '',
 category TEXT NOT NULL DEFAULT '',
 subject TEXT NOT NULL DEFAULT '',
 material_type TEXT NOT NULL DEFAULT '',
 details TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','fulfilled','closed')),
 created_at INTEGER NOT NULL,
 updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_community_owner ON community_requests(owner_hash,created_at);
CREATE INDEX IF NOT EXISTS idx_community_status ON community_requests(status,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_community_duplicate ON community_requests(owner_hash,batch,semester,category,subject,material_type) WHERE kind='request' AND status='pending';
CREATE TABLE IF NOT EXISTS community_limits (
 client_hash TEXT NOT NULL,
 window_start INTEGER NOT NULL,
 attempts INTEGER NOT NULL,
 PRIMARY KEY(client_hash,window_start)
);
