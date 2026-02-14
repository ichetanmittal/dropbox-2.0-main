-- =============================================
-- Dropbox 2.0 — Database Schema
-- Run this in Supabase SQL Editor
-- =============================================

-- 1. Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  dropbox_access_token TEXT,
  dropbox_refresh_token TEXT,
  dropbox_token_expires_at TIMESTAMPTZ,
  storage_used_bytes BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Tracked files
CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  dropbox_path TEXT NOT NULL,
  dropbox_file_id TEXT,
  file_name TEXT NOT NULL,
  file_type TEXT,
  file_size_bytes BIGINT,
  latest_dropbox_rev TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, dropbox_path)
);

-- 3. Version history
CREATE TABLE versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID REFERENCES files(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  version_number INT NOT NULL,
  snapshot_storage_key TEXT,
  snapshot_size_bytes BIGINT,
  dropbox_rev_before TEXT,
  dropbox_rev_after TEXT,
  action_type TEXT NOT NULL,
  change_summary TEXT,
  change_details JSONB,
  actor TEXT NOT NULL,
  chat_session_id UUID,
  ai_reasoning TEXT,
  related_file_ids UUID[],
  approval_state TEXT DEFAULT 'pending',
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Chat sessions
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  started_at TIMESTAMPTZ DEFAULT now(),
  ended_at TIMESTAMPTZ,
  files_touched UUID[],
  message_count INT DEFAULT 0
);

-- 5. Chat messages
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  tool_calls JSONB,
  files_referenced UUID[],
  created_at TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- Indexes
-- =============================================
CREATE INDEX idx_versions_file_created ON versions(file_id, created_at DESC);
CREATE INDEX idx_versions_session ON versions(chat_session_id);
CREATE INDEX idx_versions_approval ON versions(approval_state, created_at);
CREATE INDEX idx_files_user ON files(user_id);
CREATE INDEX idx_chat_sessions_user ON chat_sessions(user_id);
CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, created_at);

-- =============================================
-- Supabase Storage Bucket
-- Run this AFTER the tables are created
-- =============================================
-- Go to Supabase Dashboard → Storage → Create Bucket:
--   Name: snapshots
--   Public: OFF
--   File size limit: 50MB
--   Allowed MIME types: (leave empty for all)

-- =============================================
-- Row Level Security (RLS) — Basic policies
-- =============================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE files ENABLE ROW LEVEL SECURITY;
ALTER TABLE versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- For now, allow service role full access (our API uses service role key)
-- In production, add per-user RLS policies
CREATE POLICY "Service role full access" ON users FOR ALL USING (true);
CREATE POLICY "Service role full access" ON files FOR ALL USING (true);
CREATE POLICY "Service role full access" ON versions FOR ALL USING (true);
CREATE POLICY "Service role full access" ON chat_sessions FOR ALL USING (true);
CREATE POLICY "Service role full access" ON chat_messages FOR ALL USING (true);
