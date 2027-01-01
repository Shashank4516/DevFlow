/** Profile, settings, photos, bookmarks, presence and call config. */
import { Router } from "express";
import { config } from "../config.js";
import { one, query } from "../db.js";
import { HttpError, badRequest, idParam, notFound, text } from "../lib/http.js";
import { DEFAULT_SETTINGS, findUserById, getSettings, toBasicDetails } from "../lib/users.js";
import { markOnline, tellFriendsStatus } from "../lib/presence.js";
import { detectMime, imageUpload, storeUpload } from "./uploads.js";
import { toNotification } from "../lib/notifications.js";

const router = Router();

/* ─── Profile and settings ─────────────────────────────────── */

const settingsPayload = async user => ({ basicDetails: toBasicDetails(user), ...(await getSettings(user.id)) });

router.get("/user-settings.php", async (req, res) => res.json(await settingsPayload(await req.getUser())));

router.get("/profile-details", async (req, res) => {
  // Images and files this user has shared in chats, newest first.
  const files = await query(
    `SELECT id, filename, mime_type, size_bytes FROM uploads WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [req.userId],
  );
  const url = f => `${config.publicUrl}/uploads/${f.id}`;
  const images = files.filter(f => f.mime_type.startsWith("image/"));
  const others = files.filter(f => !f.mime_type.startsWith("image/"));
  res.json({
    basicDetails: toBasicDetails(await req.getUser()),
    media: { total: images.length, list: images.map((f, i) => ({ id: i + 1, url: url(f) })) },
    attachedFiles: {
      total: others.length,
      list: others.map((f, i) => ({
        id: i + 1,
        fileName: f.filename,
        size: `${Math.max(1, Math.round(f.size_bytes / 1024))} KB`,
        downloadUrl: url(f),
        icon: f.mime_type === "application/pdf" ? "bx bxs-file-pdf" : "bx bxs-file",
      })),
    },
  });
});

const PROFILE_FIELDS = { firstName: "first_name", lastName: "last_name", title: "title", description: "description", location: "location" };
const SETTING_FIELDS = Object.keys(DEFAULT_SETTINGS); // status, theme, privacy, security

router.all("/update-user-settings.php", async (req, res) => {
  if (!["PUT", "POST"].includes(req.method)) throw new HttpError(405, "method_not_allowed");
  const { field, value } = req.body || {};

  if (field === "basicDetails") {
    if (!value || typeof value !== "object") throw badRequest("invalid_value");
    const sets = [];
    const params = [req.userId];
    for (const [key, column] of Object.entries(PROFILE_FIELDS)) {
      if (!(key in value)) continue;
      params.push(text(value[key], key, { max: key === "description" ? 2000 : 200 }));
      sets.push(`${column} = $${params.length}`);
    }
    // Email changes are not accepted here: they would need re-verification.
    if (sets.length) await query(`UPDATE users SET ${sets.join(", ")}, updated_at = now() WHERE id = $1`, params);
    return res.json("Settings updated");
  }

  if (!SETTING_FIELDS.includes(field)) throw badRequest("unknown_field");
  const json = JSON.stringify(value ?? null);
  if (json.length > 10_000) throw badRequest("value_too_large");
  await query(
    `INSERT INTO user_settings (user_id, settings) VALUES ($1, jsonb_build_object($2::text, $3::jsonb))
     ON CONFLICT (user_id) DO UPDATE SET settings = user_settings.settings || EXCLUDED.settings, updated_at = now()`,
    [req.userId, field, json],
  );
  if (field === "status") await tellFriendsStatus(req.userId);
  res.json("Settings updated");
});

/* ─── Profile photos ───────────────────────────────────────── */

const PHOTO_LIMITS = { avatar: 2 * 1024 * 1024, cover: 3 * 1024 * 1024 };

/** Turns `data:image/...;base64,...` into a multer-like file, after checking it really is an image. */
const fileFromDataUrl = (value, name) => {
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(value);
  if (!match) throw badRequest(`invalid_${name}`);
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length > PHOTO_LIMITS[name]) throw badRequest(`${name}_too_large`);
  return { buffer, size: buffer.length, mimetype: `image/${match[1].toLowerCase()}`, originalname: `${name}.${match[1]}` };
};

router.post(
  "/api/profile/update.php",
  imageUpload.fields([
    { name: "avatar", maxCount: 1 },
    { name: "cover", maxCount: 1 },
  ]),
  async (req, res) => {
    const updates = {};
    for (const name of ["avatar", "cover"]) {
      const file = req.files?.[name]?.[0] ?? (typeof req.body?.[name] === "string" ? fileFromDataUrl(req.body[name], name) : null);
      if (!file) continue;
      if (file.size > PHOTO_LIMITS[name]) throw badRequest(`${name}_too_large`);
      const mime = detectMime(file.buffer, file.mimetype, file.originalname);
      if (!mime || !["image/jpeg", "image/png", "image/webp"].includes(mime)) throw badRequest(`invalid_${name}`);
      updates[name === "avatar" ? "profile_image" : "cover_image"] = (await storeUpload(file, req.userId)).path;
    }
    if (!Object.keys(updates).length) throw badRequest("avatar_or_cover_required");

    const columns = Object.keys(updates);
    await query(
      `UPDATE users SET ${columns.map((c, i) => `${c} = $${i + 2}`).join(", ")}, updated_at = now() WHERE id = $1`,
      [req.userId, ...Object.values(updates)],
    );
    const user = await findUserById(req.userId);
    const details = toBasicDetails(user);
    res.json({
      ok: true,
      profile: details.profile,
      coverImage: details.coverImage,
      profile_image: details.profile || null,
      cover_image: details.coverImage || null,
    });
  },
);

/* ─── Bookmarks (each user sees only their own) ────────────── */

const toBookmark = b => ({ id: b.id, icon: b.icon, title: b.title, desc: b.desc });

router.get("/api/bookmarks/list.php", async (req, res) => {
  const rows = await query(`SELECT id, icon, title, "desc" FROM user_bookmarks WHERE user_id = $1 ORDER BY created_at DESC`, [
    req.userId,
  ]);
  res.json(rows.map(toBookmark));
});

const readBookmark = body => ({
  icon: text(body?.icon, "icon", { max: 64 }) || "bx bx-pin",
  title: text(body?.title, "title", { max: 255, required: true }),
  desc: text(body?.desc, "desc", { max: 2000 }),
});

router.post("/api/bookmarks/create.php", async (req, res) => {
  const b = readBookmark(req.body);
  const row = await one(
    `INSERT INTO user_bookmarks (user_id, icon, title, "desc") VALUES ($1, $2, $3, $4) RETURNING id, icon, title, "desc"`,
    [req.userId, b.icon, b.title, b.desc],
  );
  res.json({ ...toBookmark(row), message: "Bookmark created" });
});

router.put(["/api/bookmarks/update.php/:id", "/api/bookmarks/update.php"], async (req, res) => {
  const id = idParam(req.params.id ?? req.body?.id ?? req.query.id, "id");
  const b = readBookmark(req.body);
  const row = await one(
    `UPDATE user_bookmarks SET icon = $3, title = $4, "desc" = $5, updated_at = now()
      WHERE id = $1 AND user_id = $2 RETURNING id`,
    [id, req.userId, b.icon, b.title, b.desc],
  );
  if (!row) throw notFound("bookmark_not_found");
  res.json("Bookmark updated");
});

router.delete(["/api/bookmarks/delete.php/:id", "/api/bookmarks/delete.php"], async (req, res) => {
  const id = idParam(req.params.id ?? req.query.id, "id");
  const row = await one("DELETE FROM user_bookmarks WHERE id = $1 AND user_id = $2 RETURNING id", [id, req.userId]);
  if (!row) throw notFound("bookmark_not_found");
  res.json("Bookmark deleted");
});

/* ─── Presence, calls ──────────────────────────────────────── */

router.post("/api/presence/ping.php", async (req, res) => {
  await markOnline(req.userId); // Tells friends straight away if this user was away.
  res.json({ ok: true });
});

/* ─── Notifications (activity feed) ────────────────────────── */
// Friend requests and unread messages are added by the app from their own endpoints.

router.get("/api/notifications/list.php", async (req, res) => {
  const rows = await query(
    `SELECT n.id, n.type, n.actor_id, n.text, n.quote, n.data, n.read_at, n.created_at,
            a.first_name AS actor_first_name, a.last_name AS actor_last_name, a.profile_image AS actor_profile_image
       FROM notifications n LEFT JOIN users a ON a.id = n.actor_id
      WHERE n.user_id = $1
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 100`,
    [req.userId],
  );
  res.json({
    notifications: rows.map(toNotification),
    unread: rows.filter(r => !r.read_at).length,
  });
});

/** Marks feed items read: `{ ids: ["feed-12", ...] }`, or `{ all: true }`. */
router.post("/api/notifications/read.php", async (req, res) => {
  if (req.body?.all === true) {
    await query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL", [req.userId]);
    return res.json({ ok: true });
  }
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [])
    .map(id => Number(String(id).replace(/^feed-/, "")))
    .filter(id => Number.isSafeInteger(id) && id > 0)
    .slice(0, 500);
  if (ids.length) {
    await query("UPDATE notifications SET read_at = now() WHERE user_id = $1 AND id = ANY($2::bigint[]) AND read_at IS NULL", [
      req.userId,
      ids,
    ]);
  }
  res.json({ ok: true });
});

// Call history is kept by the real-time (Firebase) layer, not this API.
router.get("/calls-list", (_req, res) => res.json([]));

let iceCache = null;
router.get("/api/webrtc/twilio-ice.php", async (_req, res) => {
  const { accountSid, authToken } = config.twilio;
  if (!accountSid || !authToken) throw new HttpError(503, "twilio_not_configured");
  if (iceCache && iceCache.expires > Date.now()) return res.json({ ice_servers: iceCache.servers });
  const twilio = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Tokens.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "Ttl=86400",
    signal: AbortSignal.timeout(10_000),
  });
  const data = await twilio.json().catch(() => null);
  if (!twilio.ok || !Array.isArray(data?.ice_servers)) throw new HttpError(502, "twilio_api_error");
  const servers = data.ice_servers
    .map(s => ({ urls: s.urls ?? s.url, ...(s.username && { username: s.username }), ...(s.credential && { credential: s.credential }) }))
    .filter(s => s.urls);
  iceCache = { servers, expires: Date.now() + 60 * 60 * 1000 }; // Tokens last 24 h; refresh hourly.
  res.json({ ice_servers: servers });
});

export default router;
