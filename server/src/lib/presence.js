/**
 * Live online/offline status. Friends get a `presence` event when someone comes online (their
 * first ping after being away) and when they go offline (their last tab closed and no other
 * tab, on any server, has pinged since).
 */
import { one, query } from "../db.js";
import { hasStream, publish, streamHandler } from "./events.js";
import { FRIEND_IDS_SQL, ONLINE_WINDOW_MS, presenceStatus } from "./social.js";

const friendIds = async userId => (await query(FRIEND_IDS_SQL, [userId])).map(r => r.friend_id);

const tellFriends = async (userId, status) => {
  try {
    await publish(await friendIds(userId), { type: "presence", userId, status });
  } catch (err) {
    console.error("Presence broadcast failed:", err.message);
  }
};

/** Records that the user is here now; tells their friends if they had been away. */
export const markOnline = async userId => {
  const row = await one(
    `WITH prev AS (SELECT last_seen_at FROM users WHERE id = $1)
     UPDATE users SET last_seen_at = now() WHERE id = $1
     RETURNING (SELECT last_seen_at FROM prev) AS before`,
    [userId],
  );
  if (row && presenceStatus(row.before) !== "Active") await tellFriends(userId, "Active");
};

/** userId -> pending offline check, so a quick reconnect cancels it. */
const pending = new Map();

/**
 * Called when the user's last live stream on this server closes. Once the online window has
 * passed, checks the database: if no tab anywhere pinged meanwhile, they are offline.
 */
export const scheduleOfflineCheck = (userId, delayMs = ONLINE_WINDOW_MS + 2000) => {
  clearTimeout(pending.get(userId));
  const timer = setTimeout(async () => {
    pending.delete(userId);
    try {
      const row = await one("SELECT last_seen_at FROM users WHERE id = $1", [userId]);
      if (row && presenceStatus(row.last_seen_at) !== "Active") await tellFriends(userId, "Away");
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
