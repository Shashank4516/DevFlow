/** Friendship, presence and the chat message shape shared by DMs and channels. */
import { config } from "../config.js";
import { one } from "../db.js";
import { fileUrl } from "./files.js";
import { badRequest } from "./http.js";
import { fullName } from "./users.js";

/* ─── Friends ──────────────────────────────────────────────── */

export const areFriends = async (a, b, client = null) => {
  const sql = `SELECT 1 FROM friend_requests
                WHERE status = 'accepted'
                  AND LEAST(requester_id, addressee_id) = LEAST($1::bigint, $2::bigint)
                  AND GREATEST(requester_id, addressee_id) = GREATEST($1::bigint, $2::bigint)`;
  const row = client ? (await client.query(sql, [a, b])).rows[0] : await one(sql, [a, b]);
  return !!row;
};

/** SQL fragment: ids of the accepted friends of user $1. */
export const FRIEND_IDS_SQL = `
  SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END AS friend_id
    FROM friend_requests
   WHERE status = 'accepted' AND $1 IN (requester_id, addressee_id)`;

/* ─── Presence ─────────────────────────────────────────────── */

export const ONLINE_WINDOW_MS = 35 * 1000; // The app pings every ~10 s while visible.

/** Whether the server confirmed the user left after their last ping. */
const leftSinceLastPing = (lastSeenAt, lastOfflineAt) =>
  !!lastOfflineAt && new Date(lastOfflineAt).getTime() >= new Date(lastSeenAt).getTime();

export const presenceStatus = (lastSeenAt, lastOfflineAt = null) =>
  lastSeenAt &&
  Date.now() - new Date(lastSeenAt).getTime() <= ONLINE_WINDOW_MS &&
  !leftSinceLastPing(lastSeenAt, lastOfflineAt)
    ? "Active"
    : "Away";

/** SQL: the status user `u` picked on their profile, if any. */
export const CHOSEN_STATUS_SQL = "(SELECT s.settings->>'status' FROM user_settings s WHERE s.user_id = u.id)";

const CHOICES = new Set(["Away", "Do not disturb"]);

/** What friends see: the status someone picked while they are here, and "Away" once they leave. */
export const shownStatus = (lastSeenAt, lastOfflineAt, chosen) => {
  const presence = presenceStatus(lastSeenAt, lastOfflineAt);
  return presence === "Active" && CHOICES.has(chosen) ? chosen : presence;
};

export const lastSeenText = (lastSeenAt, lastOfflineAt = null) => {
  if (!lastSeenAt) return "Offline";
  const minutes = Math.round((Date.now() - new Date(lastSeenAt).getTime()) / 60000);
  if (minutes < 1) return leftSinceLastPing(lastSeenAt, lastOfflineAt) ? "Last seen just now" : "Online";
  if (minutes < 60) return `Last seen ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Last seen ${hours} h ago`;
  return `Last seen ${Math.round(hours / 24)} d ago`;
};

/* ─── Attachments ──────────────────────────────────────────── */

const UPLOAD_PATH = /^\/uploads\/[0-9a-f-]{36}$/;
const KINDS = new Set(["image", "file", "voice"]);

/**
 * Validates attachments sent with a message. Only files uploaded to this server are
 * accepted, so a message can never carry a link to another site or a `javascript:` URL.
 */
export const readAttachments = raw => {
  if (raw == null) return [];
  if (!Array.isArray(raw) || raw.length > 10) throw badRequest("invalid_attachments");
  return raw.map(item => {
    let url = String(item?.url || "");
    if (url.startsWith(config.publicUrl)) url = url.slice(config.publicUrl.length);
    if (!UPLOAD_PATH.test(url)) throw badRequest("invalid_attachment_url");
    return {
      url,
      type: KINDS.has(item.type) ? item.type : "file",
      name: String(item.name || "attachment").slice(0, 200),
      size: Number.isFinite(Number(item.size)) ? Number(item.size) : 0,
      mimeType: String(item.mimeType || "").slice(0, 100),
      duration: item.duration == null || !Number.isFinite(Number(item.duration)) ? null : Number(item.duration),
    };
  });
};

const formatSize = bytes => {
  if (bytes < 1024) return `${bytes} B`;
  let size = bytes / 1024;
  for (const unit of ["KB", "MB", "GB"]) {
    if (size < 1024) return `${Math.round(size * 10) / 10} ${unit}`;
    size /= 1024;
  }
  return `${Math.round(size * 10) / 10} TB`;
};

/* ─── Messages ─────────────────────────────────────────────── */

/**
 * The message shape the chat UI renders. `row` needs id, body, attachments, sender_id,
 * created_at, is_pinned, pinned_at, plus `receiver` and `read`.
 */
export const toMessage = (row, { receiver, read, readAt }) => {
  const message = {
    mId: String(row.id),
    text: row.body || "",
    time: new Date(row.created_at).toISOString(),
    meta: { sender: String(row.sender_id), receiver: String(receiver), sent: true, received: true, read: !!read },
    isPinned: !!row.is_pinned,
    pinnedAt: row.pinned_at ? new Date(row.pinned_at).toISOString() : null,
  };
  if (readAt) message.meta.readAt = new Date(readAt).toISOString();
  const list = Array.isArray(row.attachments) ? row.attachments : [];
  const images = list.filter(a => a.type === "image").map((a, i) => ({ id: i + 1, downloadLink: fileUrl(a.url) }));
  const files = list
    .filter(a => a.type !== "image")
    .map((a, i) => ({
      id: i + 1,
      name: a.name,
      downloadLink: fileUrl(a.url),
      desc: a.size ? formatSize(a.size) : "",
      type: a.type,
      mimeType: a.mimeType || "",
      duration: a.duration ?? null,
    }));
  if (images.length) message.image = images;
  if (files.length) message.attachments = files;
  if (row.sender_first_name !== undefined) {
    message.meta.userData = {
      id: row.sender_id,
      firstName: row.sender_first_name,
      lastName: row.sender_last_name,
      profileImage: fileUrl(row.sender_profile_image) || null,
    };
  }
  return message;
};

/** The id of the message being answered, or null for an ordinary message. */
export const readReplyId = raw => {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/**
 * Turns rows into messages and adds `replyOf`, the quoted original, to the replies.
 * `loadOriginals(ids)` returns the rows of those messages.
 */
export const withReplies = async (rows, toShape, loadOriginals) => {
  const ids = [...new Set(rows.map(row => row.reply_to_id).filter(Boolean))];
  const originals = new Map((ids.length ? await loadOriginals(ids) : []).map(row => [row.id, toShape(row)]));
  return rows.map(row => {
    const replyOf = originals.get(row.reply_to_id);
    return replyOf ? { ...toShape(row), replyOf } : toShape(row);
  });
};

/** Chat list preview: last message of a conversation. */
export const toLastMessage = (row, me, isGroup) => {
  if (!row?.last_created_at) return undefined;
  const fromMe = row.last_sender_id === me;
  const attachments = Array.isArray(row.last_attachments) ? row.last_attachments : [];
  return {
    text: row.last_body || "",
    time: new Date(row.last_created_at).toISOString(),
    fromMe,
    // Direct messages only: whether the other person has seen my last message.
    read: !isGroup && fromMe ? !!row.last_is_read : undefined,
    senderName: isGroup && !fromMe ? row.last_sender_first_name : undefined,
    kind: row.last_body
      ? undefined
      : attachments.some(a => a.type === "image")
        ? "image"
        : attachments.length
          ? "file"
          : undefined,
  };
};

export { fileUrl, fullName };
