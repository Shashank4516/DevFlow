-- Comments written beside the board belong to the project itself; the others belong to one task.
ALTER TABLE project_task_comments
  ALTER COLUMN task_id DROP NOT NULL,
  ADD COLUMN project_id BIGINT REFERENCES projects(id) ON DELETE CASCADE,
  ADD CONSTRAINT project_task_comments_place CHECK (num_nonnulls(task_id, project_id) = 1);
CREATE INDEX project_task_comments_project_idx ON project_task_comments (project_id, id) WHERE project_id IS NOT NULL;
