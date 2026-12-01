-- DevFlow schema for PostgreSQL.
-- Ported from the PHP/MySQL backend (backend/migrations/run.php and the tables that the
-- PHP endpoints created on the fly), with foreign keys, CHECK constraints and jsonb.

-- ─── Users and sign-in ──────────────────────────────────────────────────────

CREATE TABLE users (
  id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          TEXT        NOT NULL,
  first_name     TEXT        NOT NULL DEFAULT '',
  last_name      TEXT        NOT NULL DEFAULT '',
  password_hash  TEXT,                         -- NULL for accounts that only use Google/GitHub
  profile_image  TEXT,
  cover_image    TEXT,
  title          TEXT        NOT NULL DEFAULT '',
  description    TEXT        NOT NULL DEFAULT '',
  location       TEXT        NOT NULL DEFAULT '',
  profile_tag    TEXT        UNIQUE,           -- Discord-style, e.g. shashank#0412
  last_seen_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower_key ON users (lower(email));

-- One row per linked Google / GitHub account.
CREATE TABLE user_identities (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider          TEXT        NOT NULL CHECK (provider IN ('google', 'github')),
  provider_user_id  TEXT        NOT NULL,
  username          TEXT,                      -- GitHub login
  access_token_enc  TEXT,                      -- AES-256-GCM, see src/lib/crypto.js
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_user_id),
  UNIQUE (user_id, provider)
);

-- Theme, privacy, status and security preferences (the PHP backend kept these in the session).
CREATE TABLE user_settings (
  user_id     BIGINT      PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE password_reset_tokens (
  token_hash  TEXT        PRIMARY KEY,         -- sha256 of the token; the token itself is only emailed
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id);

-- express-session store (connect-pg-simple layout).
CREATE TABLE sessions (
  sid     TEXT         PRIMARY KEY,
  sess    JSONB        NOT NULL,
  expire  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX sessions_expire_idx ON sessions (expire);

-- ─── Friends ────────────────────────────────────────────────────────────────

CREATE TABLE friend_requests (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  requester_id  BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id  BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT        NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id)
);
-- One relationship per pair of people, whichever of them sent the request.
CREATE UNIQUE INDEX friend_requests_pair_key
  ON friend_requests (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));
CREATE INDEX friend_requests_addressee_idx ON friend_requests (addressee_id, status);
CREATE INDEX friend_requests_requester_idx ON friend_requests (requester_id, status);

CREATE TABLE friend_favorites (
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id   BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id)
);

CREATE TABLE friend_dm_archived (
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peer_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, peer_id)
);

-- ─── Direct messages ────────────────────────────────────────────────────────

CREATE TABLE conversations (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_a_id   BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,  -- always the lower id
  user_b_id   BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_a_id < user_b_id),
  UNIQUE (user_a_id, user_b_id)
);
CREATE INDEX conversations_user_b_idx ON conversations (user_b_id);

CREATE TABLE messages (
  id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversation_id  BIGINT      NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id        BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id      BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body             TEXT        NOT NULL DEFAULT '',
  attachments      JSONB       NOT NULL DEFAULT '[]'::jsonb,
  is_read          BOOLEAN     NOT NULL DEFAULT false,
  is_pinned        BOOLEAN     NOT NULL DEFAULT false,
  pinned_at        TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_created_idx ON messages (conversation_id, created_at, id);
CREATE INDEX messages_receiver_unread_idx ON messages (receiver_id) WHERE NOT is_read;

-- ─── Channels (group chat) ──────────────────────────────────────────────────

CREATE TABLE chat_channels (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name         TEXT        NOT NULL,
  description  TEXT        NOT NULL DEFAULT '',
  created_by   BIGINT      REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE chat_channel_members (
  channel_id  BIGINT      NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);
CREATE INDEX chat_channel_members_user_idx ON chat_channel_members (user_id);

CREATE TABLE chat_channel_messages (
  id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  channel_id   BIGINT      NOT NULL REFERENCES chat_channels(id) ON DELETE CASCADE,
  sender_id    BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body         TEXT        NOT NULL DEFAULT '',
  attachments  JSONB       NOT NULL DEFAULT '[]'::jsonb,
  is_pinned    BOOLEAN     NOT NULL DEFAULT false,
  pinned_at    TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX chat_channel_messages_channel_created_idx ON chat_channel_messages (channel_id, created_at, id);

-- ─── Stack / Kanban ─────────────────────────────────────────────────────────

CREATE TABLE projects (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id    BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX projects_owner_idx ON projects (owner_id);

CREATE TABLE project_members (
  project_id  BIGINT      NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role        TEXT        NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON project_members (user_id);

CREATE TABLE project_tasks (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id        BIGINT      NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title             TEXT        NOT NULL,
  description       TEXT        NOT NULL DEFAULT '',
  column_key        TEXT        NOT NULL DEFAULT 'todo'
                                CHECK (column_key IN ('todo', 'inprogress', 'review', 'complete')),
  sort_order        INTEGER     NOT NULL DEFAULT 0,
  files_count       INTEGER     NOT NULL DEFAULT 0,
  comments_count    INTEGER     NOT NULL DEFAULT 0,
  badges            JSONB       NOT NULL DEFAULT '[]'::jsonb,
  assignee_user_id  BIGINT      REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_tasks_board_idx ON project_tasks (project_id, column_key, sort_order);
CREATE INDEX project_tasks_assignee_idx ON project_tasks (assignee_user_id);

CREATE TABLE project_task_todos (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     BIGINT      NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  text        TEXT        NOT NULL,
  is_done     BOOLEAN     NOT NULL DEFAULT false,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_task_todos_task_idx ON project_task_todos (task_id, sort_order, id);

CREATE TABLE project_repos (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id      BIGINT      NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  repo_full_name  TEXT        NOT NULL,
  default_branch  TEXT        NOT NULL DEFAULT 'main',
  sort_order      INTEGER     NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (project_id, repo_full_name)
);

-- ─── Bookmarks ──────────────────────────────────────────────────────────────

CREATE TABLE user_bookmarks (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  icon        TEXT        NOT NULL DEFAULT 'bx bx-pin',
  title       TEXT        NOT NULL,
  "desc"      TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX user_bookmarks_user_idx ON user_bookmarks (user_id, created_at DESC);

-- ─── Uploads ────────────────────────────────────────────────────────────────
-- Files live in Postgres so they survive redeploys (Railway disks are wiped on deploy).

CREATE TABLE uploads (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    BIGINT      REFERENCES users(id) ON DELETE SET NULL,
  filename    TEXT        NOT NULL,
  mime_type   TEXT        NOT NULL,
  size_bytes  INTEGER     NOT NULL,
  data        BYTEA       NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX uploads_owner_idx ON uploads (owner_id);
