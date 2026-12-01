/**
 * Sign-in sessions, built for traffic.
 *
 * - The cookie holds a random 256-bit token. Only its sha256 is stored (auth_sessions), so a
 *   database leak cannot be replayed as live sessions.
 * - Each server keeps the sessions it has checked in memory for SESSION_CACHE_SECONDS, so most
 *   requests need no database query to authenticate.
 * - The idle expiry is extended at most every SESSION_TOUCH_MINUTES, not on every request.
 * - Revoking a session (logout, password change, "sign out everywhere") tells every server at
 *   once through Postgres NOTIFY; the cache lifetime is only the fallback if that is missed.
 */
import { config } from "../config.js";
import { createPool, one, pool, query } from "../db.js";
import { randomToken, sha256 } from "./crypto.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const IDLE_MS = config.sessions.idleDays * DAY_MS;
const MAX_MS = config.sessions.maxDays * DAY_MS;
const CACHE_MS = config.sessions.cacheSeconds * 1000;
const TOUCH_MS = config.sessions.touchMinutes * 60 * 1000;
const MAX_CACHED = 50_000;
const MAX_SESSIONS_PER_USER = 50;
const CHANNEL = "devflow_sessions_revoked";
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes, base64url

/* ─── Cookie ───────────────────────────────────────────────── */

const secure = config.isProduction || config.cookieSameSite === "none";
// __Host- cookies must be Secure, for this host only, path "/": browsers refuse to let
// another subdomain or an http page set or overwrite them.
export const SESSION_COOKIE = secure ? "__Host-devflow_session" : "devflow_session";
const LEGACY_COOKIES = ["devflow_sid"]; // express-session, before migration 003

const cookieOptions = { httpOnly: true, secure, sameSite: config.cookieSameSite, path: "/" };

export const parseCookies = header => {
  const out = {};
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const name = part.slice(0, i).trim();
    if (!(name in out)) {
      try {
        out[name] = decodeURIComponent(part.slice(i + 1).trim());
      } catch {
        out[name] = part.slice(i + 1).trim();
      }
    }
  }
  return out;
};

const setSessionCookie = (res, token, expiresAt) =>
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, expires: new Date(expiresAt) });

export const clearSessionCookie = res => {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
  LEGACY_COOKIES.forEach(name => res.clearCookie(name, { ...cookieOptions, path: "/" }));
};

/* ─── In-memory cache (per server) ─────────────────────────── */

/** token hash -> { sessionId, userId, expiresAt, absoluteExpiresAt, lastSeenAt, cachedAt } */
const cache = new Map();

const remember = (hash, entry) => {
  cache.delete(hash); // Re-insert at the end: Map order makes this a simple LRU.
  cache.set(hash, entry);
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
};

const forget = hashes => hashes.forEach(h => cache.delete(h));

export const sessionCacheSize = () => cache.size;

/* ─── Revocation fan-out (Postgres LISTEN/NOTIFY) ──────────── */

const broadcast = async hashes => {
  // NOTIFY payloads are limited to 8000 bytes: about 100 hashes per message.
  for (let i = 0; i < hashes.length; i += 100) {
    await pool.query("SELECT pg_notify($1, $2)", [CHANNEL, JSON.stringify(hashes.slice(i, i + 100))]).catch(err => {
      console.error("Session revocation broadcast failed:", err.message);
    });
  }
};

let listener = null;
let stopped = false;

/**
 * Listens for sessions revoked on other servers. Needs a session-mode connection: with a
 * transaction pooler (Supabase :6543) set DIRECT_URL. Without it, revoked sessions still stop
 * working on other servers within SESSION_CACHE_SECONDS.
 */
export const startSessionSync = async () => {
  stopped = false;
  let delay = 1000;
  const connect = async () => {
    if (stopped) return;
    const listenPool = createPool(config.directDatabaseUrl || config.databaseUrl, 1);
    try {
      const client = await listenPool.connect();
      await client.query(`LISTEN ${CHANNEL}`);
      listener = { client, listenPool };
      cache.clear(); // Anything revoked while disconnected is re-checked.
      delay = 1000;
      client.on("notification", msg => {
        try {
          forget(JSON.parse(msg.payload));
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
      console.warn(`Session sync unavailable (${err.message}); revoked sessions expire from caches within ${config.sessions.cacheSeconds}s.`);
      delay = Math.min(delay * 2, 60_000);
      setTimeout(connect, delay).unref();
    }
  };
  await connect();
};

export const stopSessionSync = async () => {
  stopped = true;
  if (listener) {
    listener.client.release(true);
    await listener.listenPool.end().catch(() => {});
    listener = null;
  }
};

/* ─── Sessions ─────────────────────────────────────────────── */

const clientInfo = req => ({
  ip: req.ip || null,
  userAgent: String(req.get("user-agent") || "").slice(0, 300) || null,
});

/** Creates a session for `userId` and sets its cookie. */
export const createSession = async (req, res, userId) => {
  const token = randomToken(32);
  const hash = sha256(token);
  const now = Date.now();
  const { ip, userAgent } = clientInfo(req);
  const row = await one(
    `INSERT INTO auth_sessions (token_hash, user_id, expires_at, absolute_expires_at, ip, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [hash, userId, new Date(now + IDLE_MS), new Date(now + MAX_MS), ip, userAgent],
  );
  remember(hash, { sessionId: row.id, userId, expiresAt: now + IDLE_MS, absoluteExpiresAt: now + MAX_MS, lastSeenAt: now, cachedAt: now });
  setSessionCookie(res, token, now + IDLE_MS);

  // Keep the newest sessions only, so scripted sign-ins cannot grow the table without bound.
  const extra = await query(
    `DELETE FROM auth_sessions WHERE id IN (
       SELECT id FROM auth_sessions WHERE user_id = $1 ORDER BY last_seen_at DESC OFFSET $2
     ) RETURNING token_hash`,
    [userId, MAX_SESSIONS_PER_USER],
  );
  if (extra.length) {
    const hashes = extra.map(r => r.token_hash);
    forget(hashes);
    broadcast(hashes);
  }
  return { sessionId: row.id, hash };
};

/** Returns `{ sessionId, userId, hash }` for a valid token, or null. */
export const resolveSession = async token => {
  if (!token || !TOKEN.test(token)) return null;
  const hash = sha256(token);
  const now = Date.now();
  let entry = cache.get(hash);
  if (entry && (now - entry.cachedAt > CACHE_MS || now >= entry.expiresAt || now >= entry.absoluteExpiresAt)) {
    cache.delete(hash);
    entry = null;
  }
  if (!entry) {
    const row = await one(
      `SELECT id, user_id, expires_at, absolute_expires_at, last_seen_at FROM auth_sessions
        WHERE token_hash = $1 AND expires_at > now() AND absolute_expires_at > now()`,
      [hash],
    );
    if (!row) return null;
    entry = {
      sessionId: row.id,
      userId: row.user_id,
      expiresAt: new Date(row.expires_at).getTime(),
      absoluteExpiresAt: new Date(row.absolute_expires_at).getTime(),
      lastSeenAt: new Date(row.last_seen_at).getTime(),
      cachedAt: now,
    };
  }
  remember(hash, entry);
  return { ...entry, hash };
};

/**
 * Extends the idle expiry, at most once per SESSION_TOUCH_MINUTES. Returns the new expiry
 * (so the cookie can be refreshed too), or null when nothing changed.
 */
export const touchSession = (session, req) => {
  const now = Date.now();
  if (now - session.lastSeenAt < TOUCH_MS) return null;
  const expiresAt = Math.min(now + IDLE_MS, session.absoluteExpiresAt);
  const entry = cache.get(session.hash);
  if (entry) Object.assign(entry, { lastSeenAt: now, expiresAt });
  const { ip, userAgent } = clientInfo(req);
  query("UPDATE auth_sessions SET last_seen_at = now(), expires_at = $2, ip = $3, user_agent = $4 WHERE id = $1", [
    session.sessionId,
    new Date(expiresAt),
    ip,
    userAgent,
  ]).catch(err => console.error("Session touch failed:", err.message));
  return expiresAt;
};

export const refreshCookie = (res, token, expiresAt) => setSessionCookie(res, token, expiresAt);

/** Ends one session (by id), optionally only if it belongs to `userId`. Returns true if it existed. */
export const revokeSession = async (sessionId, userId = null) => {
  const rows = await query(
    `DELETE FROM auth_sessions WHERE id = $1 AND ($2::bigint IS NULL OR user_id = $2) RETURNING token_hash`,
    [sessionId, userId],
  );
  const hashes = rows.map(r => r.token_hash);
  forget(hashes);
  await broadcast(hashes);
  return rows.length > 0;
};

/** Ends every session of `userId`, except `exceptSessionId` if given. Returns how many. */
export const revokeUserSessions = async (userId, exceptSessionId = null, client = null) => {
  const sql = `DELETE FROM auth_sessions WHERE user_id = $1 AND ($2::bigint IS NULL OR id <> $2) RETURNING token_hash`;
  const rows = client ? (await client.query(sql, [userId, exceptSessionId])).rows : await query(sql, [userId, exceptSessionId]);
  const hashes = rows.map(r => r.token_hash);
  forget(hashes);
  await broadcast(hashes);
  return rows.length;
};

export const listSessions = userId =>
  query(
    `SELECT id, created_at, last_seen_at, expires_at, ip, user_agent FROM auth_sessions
      WHERE user_id = $1 AND expires_at > now() AND absolute_expires_at > now()
      ORDER BY last_seen_at DESC`,
    [userId],
  );

/* ─── Housekeeping ─────────────────────────────────────────── */

/** Deletes expired sessions, old lockout rows and used/expired email links, in batches. */
export const cleanupExpired = async () => {
  const batched = async sql => {
    let total = 0;
    for (let i = 0; i < 100; i++) {
      const { rowCount } = await pool.query(sql);
      total += rowCount;
      if (rowCount < 5000) break;
    }
    return total;
  };
  const sessions = await batched(
    `DELETE FROM auth_sessions WHERE id IN (
       SELECT id FROM auth_sessions WHERE expires_at < now() OR absolute_expires_at < now() LIMIT 5000)`,
  );
  await pool.query(
    `DELETE FROM auth_login_failures
      WHERE window_started < now() - interval '1 day' AND (locked_until IS NULL OR locked_until < now())`,
  );
  await batched(
    `DELETE FROM password_reset_tokens WHERE token_hash IN (
       SELECT token_hash FROM password_reset_tokens WHERE expires_at < now() - interval '1 day' LIMIT 5000)`,
  );
  return { sessions };
};

let cleanupTimer = null;
export const startCleanup = () => {
  const run = () => cleanupExpired().catch(err => console.error("Session cleanup failed:", err.message));
  setTimeout(run, 30_000).unref();
  cleanupTimer = setInterval(run, 60 * 60 * 1000);
  cleanupTimer.unref();
};
