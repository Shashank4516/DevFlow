/** Activity feed rows (see db/migrations/002_notifications.sql). */
import { query } from "../db.js";
import { fileUrl } from "./files.js";
import { fullName } from "./users.js";
import { publish } from "./events.js";

export const COLUMN_LABELS = { todo: "To Do", inprogress: "In Progress", review: "Review", complete: "Complete" };

export const taskRef = task => ({
  code: `DF-${task.id}`,
  title: task.title,
  status: COLUMN_LABELS[task.column_key] || task.column_key,
});

/**
 * Notifies each user in `userIds` (never the actor themselves). Failures are logged, not
 * thrown: a missing notification must not undo the action that caused it.
 */
export const notify = async ({ userIds, actorId = null, type, text, quote = null, data = {} }) => {
  const recipients = [...new Set(userIds.map(Number))].filter(id => id > 0 && id !== actorId);
  if (!recipients.length) return;
  try {
    await query(
      `INSERT INTO notifications (user_id, actor_id, type, text, quote, data)
       SELECT unnest($1::bigint[]), $2, $3, $4, $5, $6::jsonb`,
      [recipients, actorId, type, text, quote ? String(quote).slice(0, 300) : null, JSON.stringify(data)],
    );
    await publish(recipients, { type: "notification", kind: type });
  } catch (err) {
    console.error(`Could not create ${type} notification:`, err.message);
  }
};

/** The shape the Notifications screen renders. */
export const toNotification = row => ({
  id: `feed-${row.id}`,
  type: row.type,
  actor: row.actor_id
    ? {
        id: row.actor_id,
        name: fullName({ first_name: row.actor_first_name, last_name: row.actor_last_name }),
        image: fileUrl(row.actor_profile_image) || null,
      }
    : { id: 0, name: row.data?.actorName || "GitHub", image: null },
  text: row.text,
  time: new Date(row.created_at).toISOString(),
  ...(row.quote && { quote: row.quote }),
  ...(row.data?.task && { task: row.data.task }),
  ...(row.data?.commit && { commit: row.data.commit }),
  ...(row.data?.channelId != null && { channelId: String(row.data.channelId) }),
  ...(row.data?.projectId != null && { projectId: Number(row.data.projectId) }),
  readByDefault: !!row.read_at,
});
