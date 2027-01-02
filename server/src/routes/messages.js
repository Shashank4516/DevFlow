/** Direct messages between friends. Ported from backend/api/messages. */
import { Router } from "express";
import { one, query, tx } from "../db.js";
import { HttpError, badRequest, idParam, notFound, text } from "../lib/http.js";
import { areFriends, readAttachments, readReplyId, toMessage, withReplies } from "../lib/social.js";
import { onDirectMessage, typingIn } from "../lib/demoTeam.js";

const router = Router();

const MESSAGE_COLUMNS = "id, sender_id, receiver_id, body, attachments, is_read, read_at, is_pinned, pinned_at, created_at, reply_to_id";

const pair = (a, b) => [Math.min(a, b), Math.max(a, b)];
const conversationKey = (a, b) => {
  const [low, high] = pair(a, b);
  return `dm_${low}__${high}`;
};

const findConversation = (me, peer) => {
  const [low, high] = pair(me, peer);
  return one("SELECT id FROM conversations WHERE user_a_id = $1 AND user_b_id = $2", [low, high]);
};

const requireFriend = async (me, peer) => {
  if (!(await areFriends(me, peer))) throw new HttpError(403, "not_friends");
};

const dmMessage = row => toMessage(row, { receiver: row.receiver_id, read: row.is_read, readAt: row.read_at });

const dmMessages = (rows, conversationId) =>
  withReplies(rows, dmMessage, ids =>
    query(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE id = ANY($1::bigint[]) AND conversation_id = $2`, [ids, conversationId]),
  );

/* ─── Read ─────────────────────────────────────────────────── */

router.get("/api/messages/list.php", async (req, res) => {
  const me = req.userId;
  const peer = idParam(req.query.with_user_id, "with_user_id");
  await requireFriend(me, peer);
  const limit = Math.max(1, Math.min(Number(req.query.limit) || 200, 500));
  const before = req.query.before ? idParam(req.query.before, "before") : null;

  const conversation = await findConversation(me, peer);
  const base = { conversationId: conversationKey(me, peer), userId: String(peer), typing: typingIn(`dm:${me}:${peer}`) };
  if (!conversation) return res.json({ ...base, messages: [], hasMore: false });

  const rows = await query(
    `SELECT ${MESSAGE_COLUMNS} FROM messages
      WHERE conversation_id = $1 AND ($3::bigint IS NULL OR id < $3)
      ORDER BY id DESC
      LIMIT $2`,
    [conversation.id, limit + 1, before],
  );
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse();

  // Opening the chat reads everything sent to me.
  await query("UPDATE messages SET is_read = true, read_at = now() WHERE conversation_id = $1 AND receiver_id = $2 AND NOT is_read", [
    conversation.id,
    me,
  ]);
  res.json({ ...base, messages: await dmMessages(page, conversation.id), hasMore });
});

/* ─── Write ────────────────────────────────────────────────── */

router.post("/api/messages/send.php", async (req, res) => {
  const me = req.userId;
  const peer = idParam(req.body?.to_user_id, "to_user_id");
  if (peer === me) throw badRequest("invalid_recipient");
  const body = text(req.body?.text, "text", { max: 5000 });
  const attachments = readAttachments(req.body?.attachments);
  const replyToId = readReplyId(req.body?.reply_to_id);
  if (!body && !attachments.length) throw badRequest("empty_message");
  if (!(await one("SELECT 1 FROM users WHERE id = $1", [peer]))) throw notFound("recipient_not_found");
  await requireFriend(me, peer);

  const [low, high] = pair(me, peer);
  const { row, conversation } = await tx(async client => {
    const conversation = (
      await client.query(
        `INSERT INTO conversations (user_a_id, user_b_id) VALUES ($1, $2)
         ON CONFLICT (user_a_id, user_b_id) DO UPDATE SET updated_at = now()
         RETURNING id`,
        [low, high],
      )
    ).rows[0];
    // Only a message of this chat can be quoted. One deleted meanwhile is simply not quoted.
    const row = (
      await client.query(
        `INSERT INTO messages (conversation_id, sender_id, receiver_id, body, attachments, reply_to_id)
         VALUES ($1, $2, $3, $4, $5::jsonb, (SELECT id FROM messages WHERE id = $6 AND conversation_id = $1))
         RETURNING ${MESSAGE_COLUMNS}`,
        [conversation.id, me, peer, body, JSON.stringify(attachments), replyToId],
      )
    ).rows[0];
    return { row, conversation };
  });
  onDirectMessage(me, peer);
  const [message] = await dmMessages([row], conversation.id);
  res.json({ conversationId: conversationKey(me, peer), userId: String(peer), message });
});

router.post("/api/messages/pin_toggle.php", async (req, res) => {
  const me = req.userId;
  const peer = idParam(req.body?.with_user_id, "with_user_id");
  const messageId = idParam(req.body?.message_id, "message_id");
  await requireFriend(me, peer);
  const conversation = await findConversation(me, peer);
  if (!conversation) throw notFound("conversation_not_found");
  const row = await one(
    `UPDATE messages
        SET is_pinned = NOT is_pinned,
            pinned_at = CASE WHEN is_pinned THEN NULL ELSE now() END
      WHERE id = $1 AND conversation_id = $2
      RETURNING ${MESSAGE_COLUMNS}`,
    [messageId, conversation.id],
  );
  if (!row) throw notFound("message_not_found");
  const [message] = await dmMessages([row], conversation.id);
  res.json({ conversationId: conversationKey(me, peer), userId: String(peer), message });
});

/** Deletes the whole conversation history, for both people (as in the PHP backend). */
router.post("/api/messages/clear_dm.php", async (req, res) => {
  const peer = idParam(req.body?.with_user_id, "with_user_id");
  await requireFriend(req.userId, peer);
  const conversation = await findConversation(req.userId, peer);
  if (conversation) await query("DELETE FROM messages WHERE conversation_id = $1", [conversation.id]);
  res.json({ ok: true, message: "Messages are Deleted!" });
});

/* ─── Older template routes the chat screens still call ────── */

router.put("/read-conversation/:id", async (req, res) => {
  const peer = idParam(req.params.id, "id");
  const conversation = await findConversation(req.userId, peer);
  if (conversation) {
    await query("UPDATE messages SET is_read = true, read_at = now() WHERE conversation_id = $1 AND receiver_id = $2 AND NOT is_read", [
      conversation.id,
      req.userId,
    ]);
  }
  res.json("Conversation read");
});

/** Deletes one of your own messages, in a direct chat or a channel. */
router.delete("/delete-message/:peer/:messageId", async (req, res) => {
  const messageId = Number(req.params.messageId);
  const peer = Number(req.params.peer); // The friend's user id for a DM, the channel id for a channel.
  if (Number.isSafeInteger(messageId) && messageId > 0 && Number.isSafeInteger(peer) && peer > 0) {
    const [low, high] = pair(req.userId, peer);
    const deleted = await one(
      `DELETE FROM messages m USING conversations c
        WHERE m.id = $1 AND m.sender_id = $2 AND m.conversation_id = c.id
          AND c.user_a_id = $3 AND c.user_b_id = $4
        RETURNING 1`,
      [messageId, req.userId, low, high],
    );
    if (!deleted) {
      await query("DELETE FROM chat_channel_messages WHERE id = $1 AND sender_id = $2 AND channel_id = $3", [
        messageId,
        req.userId,
        peer,
      ]);
    }
  }
  res.json("Message deleted");
});

router.post("/forward-message", (_req, res) => res.json("Message forwarded"));
router.delete("/user-delete-img/:peer/:messageId", (_req, res) => res.json("Image deleted"));
router.all(["/receive-message/:id", "/read-message/:id", "/receive-message-from-user/:id"], (_req, res) => res.json("OK"));

export default router;
