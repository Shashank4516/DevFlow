/**
 * Live events for signed-in browsers, over Server-Sent Events (GET /api/events/stream).
 *
 * `publish(userIds, event)` reaches every open tab of those users, on every server instance:
 * events fan out through Postgres NOTIFY, and each instance delivers to the tabs connected
 * to it. If the LISTEN connection is down, events are delivered to this instance's tabs only;
 * the browser's own polling picks up the rest.
 */
import { config } from "../config.js";
import { createPool, pool } from "../db.js";

const CHANNEL = "devflow_events";
const HEARTBEAT_MS = 25_000;
const MAX_STREAMS_PER_USER = 10;

/** userId -> Set of open SSE responses */
const streams = new Map();

const write = (res, event) => {
  try {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  } catch {
    // The connection is closing; its "close" handler removes it.
  }
};

const deliver = (userIds, event) => {
  for (const id of userIds) {
    const set = streams.get(Number(id));
    if (set) for (const res of set) write(res, event);
  }
};

/* ─── Fan-out across instances (Postgres LISTEN/NOTIFY) ────── */

let listener = null;
let stopped = false;

/**
 * Sends `event` (a small JSON object with a `type`) to `userIds`. Never throws: a missed live
 * event only means the browser sees the change on its next poll.
 */
export const publish = async (userIds, event) => {
  const ids = [...new Set(userIds.map(Number))].filter(id => id > 0);
  if (!ids.length) return;
  if (!listener) {
    deliver(ids, event);
    return;
  }
  // NOTIFY payloads are limited to 8000 bytes.
  for (let i = 0; i < ids.length; i += 500) {
    await pool
      .query("SELECT pg_notify($1, $2)", [CHANNEL, JSON.stringify({ u: ids.slice(i, i + 500), e: event })])
      .catch(err => {
        console.error("Live event broadcast failed:", err.message);
        deliver(ids.slice(i, i + 500), event);
      });
  }
};

/** Same connection rules as session sync: needs a session-mode connection (DIRECT_URL). */
export const startEventSync = async () => {
  stopped = false;
  let delay = 1000;
  const connect = async () => {
    if (stopped) return;
    const listenPool = createPool(config.directDatabaseUrl || config.databaseUrl, 1);
    try {
      const client = await listenPool.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      listener = { client, listenPool };
      delay = 1000;
      client.on("notification", msg => {
        try {
          const { u, e } = JSON.parse(msg.payload);
          deliver(u, e);
        } catch {
          // Ignore malformed payloads.
        }
      });
      client.on("error", () => {
        listener = null;
        client.release(true);
        listenPool.end().catch(() => {});
        setTimeout(connect, delay);
      });
    } catch (err) {
      await listenPool.end().catch(() => {});
      console.warn(`Live event sync unavailable (${err.message}); events reach this server's tabs only.`);
      delay = Math.min(delay * 2, 60_000);
      setTimeout(connect, delay).unref();
    }
  };
  await connect();
};

/** Ends every open stream (browsers reconnect, to another instance during a deploy). */
export const endStreams = () => {
  for (const set of streams.values()) for (const res of set) res.end();
  streams.clear();
};

export const stopEventSync = async () => {
  stopped = true;
  endStreams();
  if (listener) {
    listener.client.release(true);
    await listener.listenPool.end().catch(() => {});
    listener = null;
  }
};

/* ─── The stream itself ────────────────────────────────────── */

/** GET /api/events/stream: keeps the response open and writes events as they happen. */
export const streamHandler = (req, res) => {
  const userId = req.userId;
  const set = streams.get(userId) || new Set();
  if (set.size >= MAX_STREAMS_PER_USER) {
    // Close the oldest tab's stream; it reconnects if that tab is still open.
    const oldest = set.values().next().value;
    set.delete(oldest);
    oldest.end();
  }

  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // Tell proxies not to buffer.
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n"); // Browser reconnect delay.
  write(res, { type: "ready" });

  set.add(res);
  streams.set(userId, set);

  // Comments keep proxies from closing an idle connection.
  const heartbeat = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      // Closing.
    }
  }, HEARTBEAT_MS);

  req.on("close", () => {
    clearInterval(heartbeat);
    set.delete(res);
    // Only remove this set: after endStreams() a newer one may already be in the map.
    if (!set.size && streams.get(userId) === set) streams.delete(userId);
  });
};

/** Whether this server has an open stream for the user. */
export const hasStream = userId => (streams.get(userId)?.size ?? 0) > 0;

export const openStreamCount = () => [...streams.values()].reduce((n, s) => n + s.size, 0);
