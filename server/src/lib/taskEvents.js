/** The history of a task (project_task_events), shown between its comments. */
import { query } from "../db.js";

/** Never fails the change it describes: a gap in the history is better than an error. */
export const recordTaskEvent = async (taskId, actorId, type, data = {}) => {
  try {
    await query("INSERT INTO project_task_events (task_id, actor_id, type, data) VALUES ($1, $2, $3, $4::jsonb)", [
      taskId,
      actorId,
      type,
      JSON.stringify(data),
    ]);
  } catch (err) {
    console.error(`Could not record "${type}" for task ${taskId}:`, err.message);
  }
};
