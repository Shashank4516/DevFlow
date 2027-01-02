-- What happened to a task, shown between its comments. Tasks from before this table simply
-- start with "created", from project_tasks.created_at.
CREATE TABLE project_task_events (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id     BIGINT      NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  actor_id    BIGINT      REFERENCES users(id) ON DELETE SET NULL,
  type        TEXT        NOT NULL,                       -- created, moved, assigned, labels, subtask
  data        JSONB       NOT NULL DEFAULT '{}'::jsonb,   -- what changed; "github": true when a push or PR did it
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_task_events_task_idx ON project_task_events (task_id, id);
