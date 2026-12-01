-- Activity feed: mentions, task assignments, review requests, channel and project invites,
-- GitHub activity. Friend requests and unread messages are not stored here: the app builds
-- those rows from /api/friends/pending.php and the chat list.

CREATE TABLE notifications (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,   -- who sees it
  actor_id    BIGINT      REFERENCES users(id) ON DELETE CASCADE,            -- who did it (NULL: GitHub)
  type        TEXT        NOT NULL CHECK (type IN (
                'mention', 'task_assigned', 'review_requested', 'missed_call',
                'github_push', 'channel_added', 'project_added')),
  text        TEXT        NOT NULL,                                          -- "assigned you a task"
  quote       TEXT,
  data        JSONB       NOT NULL DEFAULT '{}'::jsonb,                      -- task, commit, channelId, projectId
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread_idx ON notifications (user_id) WHERE read_at IS NULL;
