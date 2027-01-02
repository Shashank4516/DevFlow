/** Group chat channels. Ported from backend/api/channels. */
import { Router } from "express";
import { one, query, tx } from "../db.js";
import { HttpError, badRequest, idParam, notFound, text } from "../lib/http.js";
import { fileUrl } from "../lib/files.js";
import { CHOSEN_STATUS_SQL, FRIEND_IDS_SQL, lastSeenText, shownStatus, readAttachments, readReplyId, toLastMessage, toMessage, withReplies } from "../lib/social.js";
import { fullName } from "../lib/users.js";
import { onChannelMessage, typingIn } from "../lib/demoTeam.js";
import { notify } from "../lib/notifications.js";
import { publish } from "../lib/events.js";

const router = Router();

const MESSAGE_SELECT = `
  m.id, m.sender_id, m.body, m.attachments, m.is_pinned, m.pinned_at, m.created_at, m.reply_to_id,
  u.first_name AS sender_first_name, u.last_name AS sender_last_name, u.profile_image AS sender_profile_image`;

const requireMember = async (channelId, userId) => {
  const row = await one("SELECT 1 FROM chat_channel_members WHERE channel_id = $1 AND user_id = $2", [channelId, userId]);
  if (!row) throw new HttpError(403, "not_channel_member");
};

const channelMessage = (row, channelId) => toMessage(row, { receiver: channelId, read: true });

const channelMessagesOf = (rows, channelId) =>
  withReplies(rows, row => channelMessage(row, channelId), ids =>
    query(
      `SELECT ${MESSAGE_SELECT} FROM chat_channel_messages m JOIN users u ON u.id = m.sender_id
        WHERE m.id = ANY($1::bigint[]) AND m.channel_id = $2`,
      [ids, channelId],
    ),
  );

router.get("/api/channels/list.php", async (req, res) => {
  const rows = await query(
    `SELECT c.id, c.name, c.description, c.created_at,
            (SELECT count(*)::int FROM chat_channel_members cm WHERE cm.channel_id = c.id) AS member_count,
            ARRAY(
              SELECT u.profile_image FROM chat_channel_members cm JOIN users u ON u.id = cm.user_id
               WHERE cm.channel_id = c.id AND u.profile_image IS NOT NULL
               ORDER BY cm.joined_at DESC LIMIT 3
            ) AS avatars,
            lm.body AS last_body, lm.attachments AS last_attachments, lm.created_at AS last_created_at,
            lm.sender_id AS last_sender_id, lm.first_name AS last_sender_first_name
       FROM chat_channels c
       JOIN chat_channel_members me ON me.channel_id = c.id AND me.user_id = $1
       LEFT JOIN LATERAL (
         SELECT m.body, m.attachments, m.created_at, m.sender_id, u.first_name
           FROM chat_channel_messages m JOIN users u ON u.id = m.sender_id
          WHERE m.channel_id = c.id ORDER BY m.created_at DESC, m.id DESC LIMIT 1
       ) lm ON true
      ORDER BY COALESCE(lm.created_at, c.updated_at) DESC, c.id DESC`,
    [req.userId],
  );
  res.json(
    rows.map(r => ({
      id: String(r.id),
      name: r.name,
      description: r.description,
      createdAt: r.created_at,
      meta: { unRead: 0 },
      memberAvatars: r.avatars.map(fileUrl),
      memberCount: r.member_count,
      lastMessage: toLastMessage(r, req.userId, true),
    })),
  );
});

router.get("/api/channels/details.php", async (req, res) => {
  const channelId = idParam(req.query.id, "id");
  await requireMember(channelId, req.userId);
  const channel = await one("SELECT id, name, description FROM chat_channels WHERE id = $1", [channelId]);
  if (!channel) throw notFound("channel_not_found");
  const members = await query(
    `SELECT u.id, u.first_name, u.last_name, u.profile_image, u.last_seen_at, u.last_offline_at,
            ${CHOSEN_STATUS_SQL} AS chosen_status
       FROM chat_channel_members cm JOIN users u ON u.id = cm.user_id
      WHERE cm.channel_id = $1
      ORDER BY u.first_name, u.last_name`,
    [channelId],
  );
  res.json({
    id: String(channel.id),
    name: channel.name,
    description: channel.description,
    meta: { unRead: 0 },
    members: members.map(u => ({
      id: u.id,
      firstName: u.first_name,
      lastName: u.last_name,
      profileImage: fileUrl(u.profile_image) || null,
      status: shownStatus(u.last_seen_at, u.last_offline_at, u.chosen_status),
      lastSeenText: lastSeenText(u.last_seen_at, u.last_offline_at),
    })),
  });
});

router.post("/api/channels/create.php", async (req, res) => {
  const name = text(req.body?.name, "name", { max: 100, required: true });
  const description = text(req.body?.description, "description", { max: 1000 });
  const requested = Array.isArray(req.body?.members) ? req.body.members.map(Number) : [];
  const wanted = [...new Set(requested.filter(id => Number.isSafeInteger(id) && id > 0 && id !== req.userId))];
  if (!wanted.length) throw badRequest("Add at least one friend to the channel");
  if (wanted.length > 200) throw badRequest("too_many_members");

  // Only friends can be added.
  const friends = new Set((await query(FRIEND_IDS_SQL, [req.userId])).map(r => r.friend_id));
  const notFriends = wanted.filter(id => !friends.has(id));
  if (notFriends.length) throw new HttpError(403, "not_friends", { user_ids: notFriends });

  const channelId = await tx(async client => {
    const channel = (
      await client.query("INSERT INTO chat_channels (name, description, created_by) VALUES ($1, $2, $3) RETURNING id", [
        name,
        description,
        req.userId,
      ])
    ).rows[0];
    await client.query(
      "INSERT INTO chat_channel_members (channel_id, user_id) SELECT $1, unnest($2::bigint[]) ON CONFLICT DO NOTHING",
      [channel.id, [req.userId, ...wanted]],
    );
    return channel.id;
  });
  // Every member's channel list (including the creator's other tabs) shows it straight away.
  await publish([req.userId, ...wanted], { type: "channels_changed", channelId: String(channelId) });
  await notify({
    userIds: wanted,
    actorId: req.userId,
    type: "channel_added",
    text: `added you to #${name}`,
    data: { channelId },
  });
  res.json("Channel Created!");
});

router.get("/api/channels/messages_list.php", async (req, res) => {
  const channelId = idParam(req.query.channel_id, "channel_id");
  await requireMember(channelId, req.userId);
  const limit = Math.max(1, Math.min(Number(req.query.limit) || 200, 500));
  const before = req.query.before ? idParam(req.query.before, "before") : null;
  const rows = await query(
    `SELECT ${MESSAGE_SELECT}
       FROM chat_channel_messages m JOIN users u ON u.id = m.sender_id
      WHERE m.channel_id = $1 AND ($3::bigint IS NULL OR m.id < $3)
      ORDER BY m.id DESC
      LIMIT $2`,
    [channelId, limit + 1, before],
  );
  res.json({
    conversationId: `channel_${channelId}`,
    channelId: String(channelId),
    messages: await channelMessagesOf(rows.slice(0, limit).reverse(), channelId),
    hasMore: rows.length > limit,
    typing: typingIn(`channel:${channelId}`),
  });
});

router.post("/api/channels/messages_send.php", async (req, res) => {
  const channelId = idParam(req.body?.channel_id, "channel_id");
  const body = text(req.body?.text, "text", { max: 5000 });
  const attachments = readAttachments(req.body?.attachments);
  const replyToId = readReplyId(req.body?.reply_to_id);
  if (!body && !attachments.length) throw badRequest("empty_message");
  await requireMember(channelId, req.userId);

  const inserted = await tx(async client => {
    const row = (
      await client.query(
        `INSERT INTO chat_channel_messages (channel_id, sender_id, body, attachments, reply_to_id)
         VALUES ($1, $2, $3, $4::jsonb, (SELECT id FROM chat_channel_messages WHERE id = $5 AND channel_id = $1))
         RETURNING id`,
        [channelId, req.userId, body, JSON.stringify(attachments), replyToId],
      )
    ).rows[0];
    await client.query("UPDATE chat_channels SET updated_at = now() WHERE id = $1", [channelId]);
    return row;
  });
  const row = await one(
    `SELECT ${MESSAGE_SELECT} FROM chat_channel_messages m JOIN users u ON u.id = m.sender_id WHERE m.id = $1`,
    [inserted.id],
  );
  // "@First Last" notifies that channel member.
  if (body.includes("@")) {
    const members = await query(
      `SELECT u.id, u.first_name, u.last_name FROM chat_channel_members cm JOIN users u ON u.id = cm.user_id
        WHERE cm.channel_id = $1 AND u.id <> $2`,
      [channelId, req.userId],
    );
    const channel = await one("SELECT name FROM chat_channels WHERE id = $1", [channelId]);
    const mentioned = members.filter(m => {
      const name = fullName(m);
      return name && body.toLowerCase().includes(`@${name.toLowerCase()}`);
    });
    await notify({
      userIds: mentioned.map(m => m.id),
      actorId: req.userId,
      type: "mention",
      text: `mentioned you in #${channel.name}`,
      quote: body,
      data: { channelId },
    });
  }
  onChannelMessage(channelId, req.userId, body, fullName(await req.getUser()));
  const [message] = await channelMessagesOf([row], channelId);
  res.json({ conversationId: `channel_${channelId}`, channelId: String(channelId), message });
});

router.post("/api/channels/messages_pin_toggle.php", async (req, res) => {
  const channelId = idParam(req.body?.channel_id, "channel_id");
  const messageId = idParam(req.body?.message_id, "message_id");
  await requireMember(channelId, req.userId);
  const updated = await one(
    `UPDATE chat_channel_messages
        SET is_pinned = NOT is_pinned, pinned_at = CASE WHEN is_pinned THEN NULL ELSE now() END
      WHERE id = $1 AND channel_id = $2 RETURNING id`,
    [messageId, channelId],
  );
  if (!updated) throw notFound("message_not_found");
  const row = await one(
    `SELECT ${MESSAGE_SELECT} FROM chat_channel_messages m JOIN users u ON u.id = m.sender_id WHERE m.id = $1`,
    [messageId],
  );
  const [message] = await channelMessagesOf([row], channelId);
  res.json({ conversationId: `channel_${channelId}`, channelId: String(channelId), message });
});

export default router;
