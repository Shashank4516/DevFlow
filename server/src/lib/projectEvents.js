/**
 * Live Kanban updates: tells every member of a project that its board changed, so open
 * boards reload without a page refresh. Rides on the same Server-Sent Events stream as
 * notifications and typing (see events.js).
 */
import { query } from "../db.js";
import { publish } from "./events.js";

/**
 * `kind` says what changed: "tasks" (create, move, edit, checklist), "members" or "repos".
 * Never throws: a missed event only means the board catches up on its next load.
 */
export const publishBoardChange = async (projectId, { kind = "tasks", taskId = null, actorId = null } = {}) => {
  try {
    const members = await query("SELECT user_id FROM project_members WHERE project_id = $1", [projectId]);
    await publish(
      members.map(m => m.user_id),
      { type: "board_changed", projectId: Number(projectId), kind, taskId: taskId == null ? null : Number(taskId), actorId },
    );
  } catch (err) {
    console.warn("Board update broadcast failed:", err.message);
  }
};
