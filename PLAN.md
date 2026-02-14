# Dropbox 2.0 — Implementation Plan

> AI-native cloud storage with version control, MCP agent file access, and time-travel revert.
> Built for the YC Hackathon: "Build an Iconic YC Company with AI"

---

## The Idea (5 lines)

1. Cloud storage where AI agents can read and edit your files via MCP
2. Every AI edit auto-saves the previous version with context: when, why, which chat session, what other files were involved
3. Changes go live immediately — you see the edited file right away
4. You can revert any file back in time — "undo what the AI did to my Excel sheet last month"
5. Press "approve" to free up storage — deletes old versions you're confident you won't need

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────┐
│                     FRONTEND (Next.js)                    │
│  File Browser │ Version Timeline │ Chat │ Search │ Graph  │
└──────────────────────┬───────────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────────────────┐
│                  NEXT.JS API ROUTES                       │
│  /api/auth  │  /api/files  │  /api/versions  │  /api/chat │
└──────┬──────────────┬──────────────┬─────────────────────┘
       │              │              │
       ▼              ▼              ▼
┌────────────┐ ┌────────────┐ ┌──────────────┐
│  DROPBOX   │ │  SUPABASE  │ │  ANTHROPIC   │
│  API       │ │  Postgres  │ │  Claude API  │
│  (files)   │ │  + Storage │ │  (AI agent)  │
│            │ │ (versions) │ │              │
└────────────┘ └────────────┘ └──────────────┘
```

### How Editing Works (Critical Flow)

```
User: "Update Q3 sales in budget.xlsx"
  │
  ▼
1. YOUR SERVER downloads budget.xlsx from Dropbox API
  │
  ▼
2. YOUR SERVER saves a snapshot (old version → Supabase Storage)
  │
  ▼
3. YOUR SERVER: AI agent edits the file in memory
  │
  ▼
4. YOUR SERVER uploads modified file back to Dropbox (overwrite)
  │
  ▼
5. Metadata saved: version_id, chat_session, reasoning, related_files
  │
  ▼
6. Dropbox syncs the updated file to all user's devices
```

> Dropbox API does NOT support in-place editing.
> Every "edit" = download → snapshot → modify → re-upload.

---

## Tech Stack

| Layer              | Technology                              |
|--------------------|-----------------------------------------|
| Frontend           | Next.js 16 (App Router) + React 19      |
| Styling            | Tailwind CSS 4 + Radix UI + Lucide icons |
| Backend            | Next.js API Routes (server-side)        |
| Database           | Supabase (PostgreSQL)                   |
| Version Storage    | Supabase Storage (S3-compatible)        |
| File Storage       | Dropbox API                             |
| AI Agent           | Anthropic Claude SDK                    |
| Auth               | Dropbox OAuth 2.0                       |
| Vector Search      | Supabase pgvector (Phase 5)             |
| Graph Viz          | @xyflow/react (React Flow)             |

---

## Database Schema (Supabase PostgreSQL)

```sql
-- Users table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  dropbox_access_token TEXT,        -- encrypted
  dropbox_refresh_token TEXT,       -- encrypted
  dropbox_token_expires_at TIMESTAMPTZ,
  storage_used_bytes BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Tracked files
CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  dropbox_path TEXT NOT NULL,
  dropbox_file_id TEXT,
  file_name TEXT NOT NULL,
  file_type TEXT,                    -- xlsx, png, pdf, etc.
  file_size_bytes BIGINT,
  latest_dropbox_rev TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, dropbox_path)
);

-- Version history (the heart of the system)
CREATE TABLE versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID REFERENCES files(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id),
  version_number INT NOT NULL,
  snapshot_storage_key TEXT,         -- path in Supabase Storage
  snapshot_size_bytes BIGINT,
  dropbox_rev_before TEXT,
  dropbox_rev_after TEXT,
  action_type TEXT NOT NULL,         -- 'ai_edit', 'user_edit', 'revert', 'create'
  change_summary TEXT,               -- human-readable: "Updated Q3 sales figures"
  change_details JSONB,              -- structured: {lines_added, cells_changed, etc.}
  actor TEXT NOT NULL,               -- 'ai_agent' or 'user'
  chat_session_id UUID,              -- links to the chat that triggered this
  ai_reasoning TEXT,                 -- why the AI made this change
  related_file_ids UUID[],           -- other files changed in same session
  approval_state TEXT DEFAULT 'pending',  -- 'pending' | 'approved'
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Chat sessions
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title TEXT,
  started_at TIMESTAMPTZ DEFAULT now(),
  ended_at TIMESTAMPTZ,
  files_touched UUID[],              -- array of file IDs
  message_count INT DEFAULT 0
);

-- Chat messages
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL,                -- 'user' | 'assistant'
  content TEXT NOT NULL,
  tool_calls JSONB,                  -- tools the AI used
  files_referenced UUID[],           -- files mentioned/edited
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_versions_file_created ON versions(file_id, created_at DESC);
CREATE INDEX idx_versions_session ON versions(chat_session_id);
CREATE INDEX idx_versions_approval ON versions(approval_state, created_at);
CREATE INDEX idx_files_user ON files(user_id);
CREATE INDEX idx_chat_sessions_user ON chat_sessions(user_id);
```

---

## Phase-by-Phase Implementation

---

### PHASE 1: Foundation (Hours 0–6)
**Goal:** Project scaffold, Supabase setup, Dropbox OAuth, basic file listing

#### 1.1 Install Dependencies
```bash
pnpm add @supabase/supabase-js @supabase/ssr dropbox @anthropic-ai/sdk
pnpm add @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-scroll-area
pnpm add @radix-ui/react-tooltip @radix-ui/react-dropdown-menu @radix-ui/react-separator
pnpm add lucide-react clsx class-variance-authority tailwind-merge
```

#### 1.2 Environment Setup
```env
# .env.local
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

DROPBOX_CLIENT_ID=
DROPBOX_CLIENT_SECRET=
DROPBOX_REDIRECT_URI=http://localhost:3000/api/auth/dropbox/callback

ANTHROPIC_API_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

#### 1.3 Supabase Setup
- [ ] Create Supabase project
- [ ] Run database schema (SQL above)
- [ ] Create `snapshots` storage bucket (private, service-role only write)
- [ ] Set up Row Level Security (RLS) policies

#### 1.4 Dropbox OAuth
- [ ] `GET /api/auth/dropbox` — Redirect to Dropbox OAuth consent screen
- [ ] `GET /api/auth/dropbox/callback` — Exchange code for tokens, create/update user
- [ ] `POST /api/auth/logout` — Clear session
- [ ] Store tokens in `users` table (encrypted)
- [ ] Token refresh middleware

#### 1.5 Basic File Listing
- [ ] `GET /api/files/list?path=` — List files/folders from Dropbox
- [ ] `GET /api/files/content?path=` — Download file content from Dropbox
- [ ] Create Supabase client helpers (`lib/supabase/server.ts`, `lib/supabase/client.ts`)
- [ ] Create Dropbox client helper (`lib/dropbox/client.ts`)

#### 1.6 Landing Page UI
- [ ] Login page with "Connect with Dropbox" button
- [ ] Demo mode option (mock data fallback)

**Checkpoint:** User can OAuth into Dropbox and see their file listing.

---

### PHASE 2: Core Version Engine (Hours 6–14)
**Goal:** The atomic snapshot-before-write pipeline + version history

#### 2.1 Atomic Write Pipeline
- [ ] `POST /api/files/write` — The critical endpoint:
  ```
  1. Validate auth
  2. Download current file from Dropbox → buffer
  3. Upload buffer to Supabase Storage (snapshot)
  4. Insert version row (status: pending)
  5. Apply edit to file (AI or manual)
  6. Upload modified file to Dropbox (overwrite)
  7. Update version row (status: applied, dropbox_rev_after)
  8. Return { file_id, version_id }
  ```
- [ ] Rollback logic: if upload fails, mark version as `failed`
- [ ] File tracking: auto-create `files` row on first edit

#### 2.2 Version History API
- [ ] `GET /api/versions?file_id=` — List all versions for a file (newest first)
- [ ] `GET /api/versions/:id` — Get single version details
- [ ] `GET /api/versions/:id/download` — Download snapshot from storage

#### 2.3 Revert API
- [ ] `POST /api/versions/revert` — Revert a file to a previous version:
  ```
  1. Download snapshot from Supabase Storage
  2. Upload to Dropbox (overwrite current file)
  3. Create new version row (action_type: 'revert', links to target version)
  ```
- [ ] Handle edge cases: file deleted, file moved, etc.

#### 2.4 Version Timeline Component
- [ ] Vertical timeline UI showing version history
- [ ] Each entry: timestamp, actor (user/AI), change summary, action type
- [ ] Expand to see AI reasoning and change details
- [ ] "Revert to this version" button
- [ ] Current version indicator

**Checkpoint:** AI edits create snapshots. User can browse version history and revert any file.

---

### PHASE 3: AI Chat + Agent Integration (Hours 14–22)
**Goal:** Chat with AI that can read and edit your Dropbox files

#### 3.1 Chat Session Management
- [ ] `POST /api/chat/sessions` — Create new chat session
- [ ] `GET /api/chat/sessions` — List user's sessions
- [ ] `GET /api/chat/sessions/:id/messages` — Get messages for a session

#### 3.2 AI Agent with Tool Use
- [ ] `POST /api/chat/send` — Send message to Claude with tools:
  ```typescript
  tools: [
    {
      name: "list_files",
      description: "List files in a Dropbox folder",
      input_schema: { path: string }
    },
    {
      name: "read_file",
      description: "Read contents of a file",
      input_schema: { path: string }
    },
    {
      name: "edit_file",
      description: "Edit a file (creates version snapshot automatically)",
      input_schema: { path: string, new_content: string, change_summary: string }
    },
    {
      name: "search_files",
      description: "Search files by name or content",
      input_schema: { query: string }
    },
    {
      name: "get_version_history",
      description: "Get version history for a file",
      input_schema: { path: string }
    },
    {
      name: "revert_file",
      description: "Revert a file to a previous version",
      input_schema: { path: string, version_id: string }
    }
  ]
  ```
- [ ] Tool execution layer: when Claude calls `edit_file`, trigger the atomic write pipeline from Phase 2
- [ ] Stream responses to frontend
- [ ] Save all messages + tool calls to `chat_messages` table
- [ ] Link versions to chat sessions via `chat_session_id`

#### 3.3 Chat UI
- [ ] Message list with user/AI bubbles
- [ ] Show tool usage badges (which tools AI used)
- [ ] File references as clickable links
- [ ] Typing indicator during streaming
- [ ] Session history sidebar

#### 3.4 Related Files Tracking
- [ ] When AI edits multiple files in one session, link them via `related_file_ids`
- [ ] "What else changed in this session?" query support

**Checkpoint:** User can chat with AI, AI edits files with full version tracking, user sees what AI did and why.

---

### PHASE 4: File Browser + Smart UI (Hours 22–28)
**Goal:** Full file management UI with Dropbox integration

#### 4.1 File Browser Component
- [ ] Folder tree navigation with breadcrumbs
- [ ] File list with icons, sizes, types, last modified
- [ ] Search/filter within current folder
- [ ] Click file to view content / select for chat
- [ ] File type icons (xlsx, pdf, png, doc, etc.)

#### 4.2 File Viewer/Preview
- [ ] Text files: syntax-highlighted code view
- [ ] Images: preview with zoom
- [ ] PDFs: embedded viewer
- [ ] Excel/CSV: table preview (basic)
- [ ] Unknown: download link + metadata

#### 4.3 Diff Viewer Component
- [ ] Side-by-side comparison of two versions
- [ ] Line-by-line diff for text files
- [ ] Change summary (lines added/removed)
- [ ] Accessible from version timeline ("Compare with previous")

#### 4.4 Main Dashboard Layout
- [ ] Three-panel layout:
  - Left: File Browser
  - Center: Version Timeline / File Preview (tabs)
  - Right: Chat Interface
- [ ] Responsive design
- [ ] Dark theme

**Checkpoint:** Full file browsing, preview, diff comparison, and chat — all connected.

---

### PHASE 5: Storage Approval + Smart Search (Hours 28–34)
**Goal:** Approval workflow for storage optimization + semantic search

#### 5.1 Approval Workflow
- [ ] Dashboard showing storage usage (total snapshot bytes)
- [ ] List of pending versions grouped by file
- [ ] "Approve" button → marks version approved, deletes snapshot from storage
- [ ] "Approve All for File" → bulk approve all versions of a file
- [ ] "Approve Session" → approve all versions from a chat session
- [ ] Storage freed counter

#### 5.2 Smart Search
- [ ] `GET /api/search?q=` — Search across:
  - File names and paths
  - Version change summaries
  - AI reasoning text
  - Chat messages
- [ ] Natural language queries: "what did Claude change in my photos folder?"
- [ ] Results grouped by: files, versions, chat sessions
- [ ] Search UI panel with results and relevance scores

#### 5.3 Search by Context
- [ ] "Show all changes from last month"
- [ ] "Show all AI edits to this file"
- [ ] "Find the version before the budget updates"
- [ ] "Show all files touched during session X"
- [ ] Filter by: date range, actor (ai/user), file type, action type

**Checkpoint:** Users can manage storage with approvals and search across all file history.

---

### PHASE 6: Knowledge Graph + Polish (Hours 34–38)
**Goal:** File relationship visualization and UX polish

#### 6.1 Knowledge Graph
- [ ] Build graph data from:
  - Files edited in the same chat session → `co_edited` edge
  - File referenced by another → `references` edge
  - File derived from another → `derived_from` edge
- [ ] React Flow visualization
- [ ] Click node to navigate to file
- [ ] Filter by edge type and confidence
- [ ] Zoom, pan, layout controls

#### 6.2 UI Polish
- [ ] Loading states and skeletons
- [ ] Error handling with user-friendly messages
- [ ] Toast notifications for actions (revert success, approve success)
- [ ] Keyboard shortcuts
- [ ] Mobile responsive tweaks
- [ ] Empty states (no files, no versions, no chat)

#### 6.3 Demo Mode
- [ ] Mock data fallback when no Dropbox connected
- [ ] Pre-populated files, versions, chat sessions
- [ ] Showcases all features without real account

**Checkpoint:** Polished product with graph visualization and demo mode.

---

### PHASE 7: Demo Prep (Hours 38–40)
**Goal:** Presentation-ready

- [ ] End-to-end demo flow:
  1. Connect Dropbox (or enter demo mode)
  2. Browse files
  3. Chat with AI: "Update the Q3 sales in budget.xlsx"
  4. Watch version appear in timeline with AI reasoning
  5. Chat: "Also update the summary doc to match"
  6. Show related files in knowledge graph
  7. Time-travel: "Revert budget.xlsx to before AI touched it"
  8. Search: "Show me all changes from that session"
  9. Approve old versions to free storage
- [ ] Record backup demo video
- [ ] Prepare 2-min pitch
- [ ] Deploy to Vercel

---

## API Route Summary

| Method | Route                           | Purpose                          | Phase |
|--------|---------------------------------|----------------------------------|-------|
| GET    | `/api/auth/dropbox`             | Start OAuth flow                 | 1     |
| GET    | `/api/auth/dropbox/callback`    | OAuth callback                   | 1     |
| POST   | `/api/auth/logout`              | Logout                           | 1     |
| GET    | `/api/files/list`               | List files in folder             | 1     |
| GET    | `/api/files/content`            | Download file content            | 1     |
| POST   | `/api/files/write`              | Atomic write with snapshot       | 2     |
| GET    | `/api/versions`                 | List versions for a file         | 2     |
| GET    | `/api/versions/:id`             | Get version details              | 2     |
| GET    | `/api/versions/:id/download`    | Download version snapshot        | 2     |
| POST   | `/api/versions/revert`          | Revert to previous version       | 2     |
| POST   | `/api/chat/sessions`            | Create chat session              | 3     |
| GET    | `/api/chat/sessions`            | List sessions                    | 3     |
| POST   | `/api/chat/send`                | Send message to AI agent         | 3     |
| POST   | `/api/versions/approve`         | Approve version (delete snapshot)| 5     |
| POST   | `/api/versions/approve-bulk`    | Bulk approve                     | 5     |
| GET    | `/api/search`                   | Smart search                     | 5     |
| GET    | `/api/graph`                    | Knowledge graph data             | 6     |
| GET    | `/api/health`                   | Health check                     | 1     |

---

## Key Design Principles

1. **No write without snapshot** — Every file mutation snapshots the previous version first
2. **Changes go live immediately** — Approval is for storage cleanup, NOT a gate
3. **Everything is linked** — Versions → chat sessions → related files → AI reasoning
4. **Revert is sacred** — User can always undo any AI change, at any point in time
5. **Storage is finite** — Approval workflow lets users manage snapshot storage proactively

---

## File Structure (Target)

```
src/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                    # Landing / Dashboard
│   ├── globals.css
│   └── api/
│       ├── health/route.ts
│       ├── auth/
│       │   ├── dropbox/route.ts        # GET: start OAuth
│       │   ├── dropbox/callback/route.ts # GET: OAuth callback
│       │   └── logout/route.ts
│       ├── files/
│       │   ├── list/route.ts
│       │   ├── content/route.ts
│       │   └── write/route.ts
│       ├── versions/
│       │   ├── route.ts               # GET: list versions
│       │   ├── [id]/route.ts          # GET: version details
│       │   ├── [id]/download/route.ts # GET: download snapshot
│       │   ├── revert/route.ts
│       │   ├── approve/route.ts
│       │   └── approve-bulk/route.ts
│       ├── chat/
│       │   ├── sessions/route.ts
│       │   └── send/route.ts
│       ├── search/route.ts
│       └── graph/route.ts
├── components/
│   ├── ui/                          # Base UI primitives
│   │   ├── button.tsx
│   │   ├── badge.tsx
│   │   ├── input.tsx
│   │   ├── scroll-area.tsx
│   │   ├── tabs.tsx
│   │   ├── dialog.tsx
│   │   └── tooltip.tsx
│   ├── file-browser/
│   │   └── file-browser.tsx
│   ├── timeline/
│   │   └── version-timeline.tsx
│   ├── chat/
│   │   └── chat-interface.tsx
│   ├── search/
│   │   └── search-panel.tsx
│   ├── graph/
│   │   └── graph-view.tsx
│   ├── diff/
│   │   └── diff-viewer.tsx
│   └── dashboard/
│       └── storage-usage.tsx
├── lib/
│   ├── supabase/
│   │   ├── client.ts               # Browser client
│   │   ├── server.ts               # Server client (service role)
│   │   └── types.ts                # Generated DB types
│   ├── dropbox/
│   │   ├── client.ts               # Dropbox API wrapper
│   │   ├── auth.ts                 # OAuth helpers
│   │   └── types.ts
│   ├── ai/
│   │   ├── agent.ts                # Claude agent with tools
│   │   └── tools.ts                # Tool definitions
│   ├── versions/
│   │   ├── snapshot.ts             # Snapshot create/retrieve
│   │   └── revert.ts              # Revert logic
│   └── utils.ts                    # Shared helpers (cn, etc.)
└── types/
    └── index.ts                    # Shared TypeScript types
```

---

## Risk Mitigation

| Risk | Mitigation |
|------|-----------|
| Dropbox API rate limits | Cache file listings, batch operations |
| Large file snapshots | Set 50MB limit for MVP, warn user |
| OAuth token expiry | Auto-refresh middleware on every API call |
| Supabase storage costs | Approval workflow to clean up old snapshots |
| AI makes bad edits | Every edit is reversible, snapshot exists |
| Demo fails live | Pre-record backup video, have demo mode |

---

## Success Criteria (Hackathon Demo)

- [ ] User connects Dropbox and browses files
- [ ] User chats with AI: "Edit my spreadsheet" → file gets edited with snapshot
- [ ] Version timeline shows the change with AI reasoning
- [ ] User reverts the file to before the AI edit
- [ ] User searches: "what did Claude change?" → finds the session
- [ ] Knowledge graph shows related files
- [ ] User approves old versions → storage freed
- [ ] Entire flow takes < 3 minutes to demo
