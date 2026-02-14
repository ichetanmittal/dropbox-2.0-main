// ========================
// Database Types
// ========================

export interface User {
  id: string;
  email: string;
  display_name: string | null;
  dropbox_access_token: string | null;
  dropbox_refresh_token: string | null;
  dropbox_token_expires_at: string | null;
  storage_used_bytes: number;
  created_at: string;
}

export interface FileRecord {
  id: string;
  user_id: string;
  dropbox_path: string;
  dropbox_file_id: string | null;
  file_name: string;
  file_type: string | null;
  file_size_bytes: number | null;
  latest_dropbox_rev: string | null;
  created_at: string;
  updated_at: string;
}

export interface Version {
  id: string;
  file_id: string;
  user_id: string;
  version_number: number;
  snapshot_storage_key: string | null;
  snapshot_size_bytes: number | null;
  dropbox_rev_before: string | null;
  dropbox_rev_after: string | null;
  action_type: "ai_edit" | "user_edit" | "revert" | "create";
  change_summary: string | null;
  change_details: Record<string, unknown> | null;
  actor: "ai_agent" | "user";
  chat_session_id: string | null;
  ai_reasoning: string | null;
  related_file_ids: string[] | null;
  approval_state: "pending" | "approved";
  approved_at: string | null;
  created_at: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string | null;
  started_at: string;
  ended_at: string | null;
  files_touched: string[] | null;
  message_count: number;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  tool_calls: Record<string, unknown>[] | null;
  files_referenced: string[] | null;
  created_at: string;
}

// ========================
// Dropbox API Types
// ========================

export interface DropboxFileEntry {
  tag: "file" | "folder";
  id: string;
  name: string;
  path_lower: string;
  path_display: string;
  size?: number;
  rev?: string;
  server_modified?: string;
  client_modified?: string;
}

// ========================
// API Response Types
// ========================

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}
