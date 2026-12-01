/**
 * "Typing…" indicators. Nothing is stored: each call is forwarded over the live event stream
 * to the other people in the chat, and their app hides it again after a few seconds without
 * an update (see Admin/src/helpers/typingStore.ts).
 */
import { Router } from "express";
import { query } from "../db.js";
import { HttpError, badRequest, idParam } from "../lib/http.js";
import { fileUrl } from "../lib/files.js";
import { areFriends } from "../lib/social.js";
import { publish } from "../lib/events.js";

const router = Router();

router.post("/api/typing.php", async (req, res) => {
  const body = req.body || {};
  const typing = body.typing !== false;
  const me = await req.getUser();
  const user = {
    id: req.userId,
    firstName: me?.first_name || "",
    lastName: me?.last_name || "",
    profileImage: fileUrl(me?.profile_image) || null,
  };

  if (body.channel_id != null) {
    const channelId = idParam(body.channel_id, "channel_id");
    const members = await query("SELECT user_id FROM chat_channel_members WHERE channel_id = $1", [channelId]);
    const ids = members.map(m => Number(m.user_id));
    if (!ids.includes(req.userId)) throw new HttpError(403, "not_channel_member");
    await publish(
      ids.filter(id => id !== req.userId),
      { type: "typing", chat: "channel", chatId: String(channelId), user, typing },
    );
  } else if (body.to_user_id != null) {
    const peerId = idParam(body.to_user_id, "to_user_id");
    if (peerId === req.userId || !(await areFriends(req.userId, peerId))) throw new HttpError(403, "not_friends");
    // For the receiver, the chat is the one with the sender.
    await publish([peerId], { type: "typing", chat: "dm", chatId: String(req.userId), user, typing });
  } else {
    throw badRequest("to_user_id_or_channel_id_required");
  }
  res.json({ ok: true });
});

export default router;
