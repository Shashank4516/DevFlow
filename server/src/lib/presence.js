/**
 * Live online/offline status. Friends get a `presence` event when someone comes online (their
 * first ping after being away) and when they go offline (their last tab closed and no tab, on
 * any server, pinged within OFFLINE_GRACE_MS after that).
 */
import { one, query } from "../db.js";
import { hasStream, publish, streamHandler } from "./events.js";
import { CHOSEN_STATUS_SQL, FRIEND_IDS_SQL, presenceStatus, shownStatus } from "./social.js";

/**
 * How long after the last tab closes before someone counts as offline. Visible tabs ping every
 * 10 s, so a longer wait means another open tab of theirs has pinged in the meantime. It also
 * covers reconnecting (the stream is reopened every 15 minutes, and after network blips).
 */
export const OFFLINE_GRACE_MS = 12_000;

const friendIds = async userId => (await query(FRIEND_IDS_SQL, [userId])).map(r => r.friend_id);

const tellFriends = async (userId, status) => {
  try {
    await publish(await friendIds(userId), { type: "presence", userId, status });
  } catch (err) {
    console.error("Presence broadcast failed:", err.message);
  }
};

/** Tells friends what to show for this user now: on coming online, or after picking a status. */
export const tellFriendsStatus = async userId => {
  const row = await one(
    `SELECT u.last_seen_at, u.last_offline_at, ${CHOSEN_STATUS_SQL} AS chosen_status FROM users u WHERE u.id = $1`,
    [userId],
  );
  if (row) await tellFriends(userId, shownStatus(row.last_seen_at, row.last_offline_at, row.chosen_status));
};

/** Records that the user is here now; tells their friends if they had been away. */
export const markOnline = async userId => {
  const row = await one(
    `WITH prev AS (SELECT last_seen_at, last_offline_at FROM users WHERE id = $1)
     UPDATE users SET last_seen_at = now() WHERE id = $1
     RETURNING (SELECT last_seen_at FROM prev) AS before, (SELECT last_offline_at FROM prev) AS offline_before`,
    [userId],
  );
  if (row && presenceStatus(row.before, row.offline_before) !== "Active") await tellFriendsStatus(userId);
};

/** userId -> pending offline check, so a quick reconnect cancels it. */
const pending = new Map();

/**
 * Called when the user's last live stream on this server closes. After the grace period, if
 * no tab anywhere has pinged since the close, records them as offline and tells their friends.
 */
export const scheduleOfflineCheck = (userId, delayMs = OFFLINE_GRACE_MS) => {
  clearTimeout(pending.get(userId));
  const closedAt = new Date();
  const timer = setTimeout(async () => {
    pending.delete(userId);
    if (hasStream(userId)) return; // Reopened on this server meanwhile.
    try {
      const left = await one(
        `UPDATE users SET last_offline_at = now()
          WHERE id = $1 AND (last_seen_at IS NULL OR last_seen_at < $2)
            AND (last_offline_at IS NULL OR last_offline_at < last_seen_at)
          RETURNING id`,
        [userId, closedAt],
      );
      if (left) await tellFriends(userId, "Away");
    } catch (err) {
      console.error("Presence check failed:", err.message);
    }
  }, delayMs);
  timer.unref();
  pending.set(userId, timer);
};

export const cancelOfflineCheck = userId => {
  clearTimeout(pending.get(userId));
  pending.delete(userId);
};

/**
 * GET /api/events/stream, with presence: opening the app marks the user online at once, and
 * closing their last tab on this server starts the offline check.
 */
export const presenceStreamHandler = (req, res) => {
  const { userId } = req;
  cancelOfflineCheck(userId);
  streamHandler(req, res);
  markOnline(userId).catch(err => console.error("Presence update failed:", err.message));
  req.on("close", () => {
    if (!hasStream(userId)) scheduleOfflineCheck(userId);
  });
};
