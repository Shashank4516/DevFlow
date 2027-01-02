-- Comments on Kanban tasks. project_tasks.comments_count held sample numbers only and is no
-- longer read: the count now comes from these rows.
CREATE TABLE project_task_comments (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     BIGINT      NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  author_id   BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body        TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_task_comments_task_idx ON project_task_comments (task_id, id);
