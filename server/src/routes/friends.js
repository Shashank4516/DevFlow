/** Friends, friend requests and profile search. Ported from backend/api/friends and api/search. */
import { Router } from "express";
import { one, query, tx } from "../db.js";
import { HttpError, badRequest, forbidden, idParam, notFound, text } from "../lib/http.js";
import { fileUrl } from "../lib/files.js";
import { CHOSEN_STATUS_SQL, FRIEND_IDS_SQL, areFriends, shownStatus, toLastMessage } from "../lib/social.js";
import { fullName } from "../lib/users.js";

const router = Router();

/* ─── Friend lists ─────────────────────────────────────────── */

/**
 * Accepted friends of the signed-in user with favourite/archived flags, unread count and
 * the last message of the conversation. `filter` narrows the list.
 */
const listFriends = async (me, filter) => {
  const where = {
    active: "arc.user_id IS NULL",
    favourites: "fav.user_id IS NOT NULL AND arc.user_id IS NULL",
    archived: "arc.user_id IS NOT NULL",
  }[filter];
  const rows = await query(
    `WITH f AS (${FRIEND_IDS_SQL})
     SELECT u.id, u.first_name, u.last_name, u.profile_image, u.title, u.location, u.last_seen_at, u.last_offline_at,
            ${CHOSEN_STATUS_SQL} AS chosen_status,
            fav.user_id IS NOT NULL AS is_favourite,
            arc.user_id IS NOT NULL AS is_archived,
            COALESCE(unread.n, 0)   AS unread,
            lm.body AS last_body, lm.attachments AS last_attachments,
            lm.created_at AS last_created_at, lm.sender_id AS last_sender_id, lm.is_read AS last_is_read
       FROM f
       JOIN users u ON u.id = f.friend_id
       LEFT JOIN friend_favorites fav  ON fav.user_id = $1 AND fav.friend_id = u.id
       LEFT JOIN friend_dm_archived arc ON arc.user_id = $1 AND arc.peer_id = u.id
       LEFT JOIN conversations c ON c.user_a_id = LEAST($1, u.id) AND c.user_b_id = GREATEST($1, u.id)
       LEFT JOIN LATERAL (
         SELECT count(*)::int AS n FROM messages m
          WHERE m.conversation_id = c.id AND m.receiver_id = $1 AND NOT m.is_read
       ) unread ON true
       LEFT JOIN LATERAL (
         SELECT body, attachments, created_at, sender_id, is_read FROM messages m
          WHERE m.conversation_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1
       ) lm ON true
      WHERE ${where}
      ORDER BY u.first_name, u.last_name`,
    [me],
  );
  return rows.map(r => ({
    id: r.id,
    uid: String(r.id), // Video-call signalling uses the same id on both sides.
    firstName: r.first_name,
    lastName: r.last_name,
    profileImage: fileUrl(r.profile_image) || "",
    status: shownStatus(r.last_seen_at, r.last_offline_at, r.chosen_status),
    about: r.title || "",
    location: r.location || "",
    meta: { unRead: r.unread },
    isFavourite: r.is_favourite,
    isArchived: r.is_archived,
    lastMessage: toLastMessage(r, me, false),
  }));
};

router.get(["/api/friends/accepted.php", "/user-contacts"], async (req, res) => {
  res.json(await listFriends(req.userId, "active"));
});

router.get("/api/friends/favorites.php", async (req, res) => {
  res.json(await listFriends(req.userId, "favourites"));
});

router.get("/api/friends/archived_list.php", async (req, res) => {
  res.json(await listFriends(req.userId, "archived"));
});

const requireFriend = async (me, other) => {
  if (!(await areFriends(me, other))) throw new HttpError(404, "not_friends");
};

router.post("/api/friends/favorite_toggle.php", async (req, res) => {
  const friendId = idParam(req.body?.target_user_id ?? req.body?.friend_id, "target_user_id");
  await requireFriend(req.userId, friendId);
  const removed = await one("DELETE FROM friend_favorites WHERE user_id = $1 AND friend_id = $2 RETURNING 1", [
    req.userId,
    friendId,
  ]);
  if (!removed) {
    await query("INSERT INTO friend_favorites (user_id, friend_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [
      req.userId,
      friendId,
    ]);
  }
  const isFavourite = !removed;
  res.json({
    status: isFavourite ? "added" : "removed",
    friend_id: friendId,
    is_favourite: isFavourite,
    message: isFavourite ? "Added to favourites" : "Removed from favourites",
  });
});

router.post("/api/friends/archive_toggle.php", async (req, res) => {
  const peerId = idParam(req.body?.target_user_id ?? req.body?.peer_id, "target_user_id");
  await requireFriend(req.userId, peerId);
  const removed = await one("DELETE FROM friend_dm_archived WHERE user_id = $1 AND peer_id = $2 RETURNING 1", [
    req.userId,
    peerId,
  ]);
  if (!removed) {
    await query("INSERT INTO friend_dm_archived (user_id, peer_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [
      req.userId,
      peerId,
    ]);
  }
  res.json({ isArchived: !removed, message: removed ? "Chat restored" : "Chat archived" });
});

/* ─── Requests ─────────────────────────────────────────────── */

router.get("/api/friends/pending.php", async (req, res) => {
  const rows = await query(
    `SELECT fr.id, fr.requester_id, fr.created_at, u.first_name, u.last_name, u.profile_image
       FROM friend_requests fr JOIN users u ON u.id = fr.requester_id
      WHERE fr.addressee_id = $1 AND fr.status = 'pending'
      ORDER BY fr.created_at DESC
      LIMIT 50`,
    [req.userId],
  );
  res.json({
    pending: rows.map(r => ({
      request_id: r.id,
      user_id: r.requester_id,
      name: fullName(r),
      profile_image: fileUrl(r.profile_image) || "",
      created_at: new Date(r.created_at).toISOString(),
    })),
  });
});

router.post("/api/friends/request.php", async (req, res) => {
  const me = req.userId;
  const target = idParam(req.body?.target_user_id ?? req.body?.user_id ?? req.body?.to_user_id, "target_user_id");
  if (target === me) throw badRequest("cannot_friend_yourself");
  if (!(await one("SELECT 1 FROM users WHERE id = $1", [target]))) throw notFound("user_not_found");

  const result = await tx(async client => {
    const existing = (
      await client.query(
        `SELECT id, requester_id, status FROM friend_requests
          WHERE LEAST(requester_id, addressee_id) = LEAST($1::bigint, $2::bigint)
            AND GREATEST(requester_id, addressee_id) = GREATEST($1::bigint, $2::bigint)
          FOR UPDATE`,
        [me, target],
      )
    ).rows[0];

    if (!existing) {
      const { rows } = await client.query(
        `INSERT INTO friend_requests (requester_id, addressee_id) VALUES ($1, $2)
         ON CONFLICT DO NOTHING RETURNING id`,
        [me, target],
      );
      // Lost a race with the other person's request: theirs stands.
      return rows[0]
        ? { status: "pending", request_id: rows[0].id, message: "Friend request sent" }
        : { status: "pending", request_id: null, message: "Friend request sent" };
    }
    if (existing.status === "accepted") return { status: "accepted", request_id: existing.id };
    if (existing.status === "pending" && existing.requester_id !== me) {
      // They already asked us: asking back accepts.
      await client.query("UPDATE friend_requests SET status = 'accepted', updated_at = now() WHERE id = $1", [existing.id]);
      return { status: "accepted", request_id: existing.id, message: "Friend request accepted" };
    }
    if (existing.status === "pending") return { status: "pending", request_id: existing.id };
    // Rejected before: send it again, from us.
    await client.query(
      `UPDATE friend_requests SET requester_id = $2, addressee_id = $3, status = 'pending', updated_at = now()
        WHERE id = $1`,
      [existing.id, me, target],
    );
    return { status: "pending", request_id: existing.id, message: "Friend request sent" };
  });
  res.json(result);
});

router.post("/api/friends/respond.php", async (req, res) => {
  const requestId = idParam(req.body?.request_id, "request_id");
  const action = String(req.body?.action || "").toLowerCase();
  if (!["accept", "reject"].includes(action)) throw badRequest("invalid_payload");

  const request = await one("SELECT addressee_id, status FROM friend_requests WHERE id = $1", [requestId]);
  if (!request) throw notFound("request_not_found");
  if (request.addressee_id !== req.userId) throw forbidden();
  if (request.status !== "pending") throw new HttpError(409, "request_not_pending");

  const status = action === "accept" ? "accepted" : "rejected";
  await query("UPDATE friend_requests SET status = $2, updated_at = now() WHERE id = $1", [requestId, status]);
  res.json({ status, request_id: requestId });
});

router.get("/api/friends/statuses.php", async (req, res) => {
  const ids = [
    ...new Set(
      String(req.query.ids || "")
        .split(",")
        .map(Number)
        .filter(n => Number.isSafeInteger(n) && n > 0 && n !== req.userId),
    ),
  ].slice(0, 100);
  const statuses = Object.fromEntries(ids.map(id => [String(id), { status: "none", request_id: null }]));
  if (ids.length) {
    const rows = await query(
      `SELECT id, requester_id, addressee_id, status FROM friend_requests
        WHERE (requester_id = $1 AND addressee_id = ANY($2::bigint[]))
           OR (addressee_id = $1 AND requester_id = ANY($2::bigint[]))`,
      [req.userId, ids],
    );
    rows.forEach(r => {
      const mine = r.requester_id === req.userId;
      const other = mine ? r.addressee_id : r.requester_id;
      const state =
        r.status === "accepted"
          ? "accepted"
          : `${mine ? "outgoing" : "incoming"}_${r.status === "pending" ? "pending" : "rejected"}`;
      statuses[String(other)] = { status: state, request_id: r.id };
    });
  }
  res.json({ statuses });
});

/* ─── Search ───────────────────────────────────────────────── */

const likeEscape = s => s.replace(/[\\%_]/g, c => `\\${c}`);

router.get("/api/search/profiles.php", async (req, res) => {
  const q = text(req.query.q, "q", { max: 100 });
  if (q.length < 2) return res.json([]);
  const pattern = `%${likeEscape(q)}%`;
  // Names and profile tags match partially; an email only matches exactly, so emails cannot be guessed.
  const rows = await query(
    `SELECT id, first_name, last_name, profile_image, profile_tag FROM users
      WHERE id <> $1
        AND ((first_name || ' ' || last_name) ILIKE $2 OR profile_tag ILIKE $2 OR lower(email) = lower($3))
      ORDER BY first_name, last_name
      LIMIT 20`,
    [req.userId, pattern, q],
  );
  res.json(
    rows.map(r => ({
      id: r.id,
      name: fullName(r),
      profile_image: fileUrl(r.profile_image) || "",
      profile_tag: r.profile_tag,
    })),
  );
});

/* ─── Older template routes the chat screens still call ────── */

router.get("/get-user-details/:id", async (req, res) => {
  const id = idParam(req.params.id, "id");
  if (id !== req.userId) await requireFriend(req.userId, id);
  const u = await one(
    `SELECT u.id, u.first_name, u.last_name, u.profile_image, u.title, u.location, u.last_seen_at, u.last_offline_at,
            ${CHOSEN_STATUS_SQL} AS chosen_status
       FROM users u WHERE u.id = $1`,
    [id],
  );
  if (!u) throw notFound("user_not_found");
  res.json({
    id: u.id,
    uid: String(u.id),
    firstName: u.first_name,
    lastName: u.last_name,
    profileImage: fileUrl(u.profile_image) || "",
    status: shownStatus(u.last_seen_at, u.last_offline_at, u.chosen_status),
    about: u.title || "",
    location: u.location || "",
  });
});

router.post("/invite-contact", (_req, res) => res.json("Invitation sent"));
router.post("/add-contact", (_req, res) => res.json("Contacts added"));

export default router;
