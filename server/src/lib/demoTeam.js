/**
 * Showcase only (SIMULATE_TEAM=true): seeded demo teammates read your message, type for
 * a moment and reply, so chat looks alive during a demo. Only accounts with an
 * @devflow.demo email ever reply. Disabled by default and refused in production.
 */
import { config } from "../config.js";
import { one, query } from "../db.js";

const REPLIES = [
  "Got it, thanks for the update!",
  "Sounds good. I will take a look now.",
  "Nice! I will update the task on the board.",
  "Agreed. Let's go with that.",
  "Sure, give me ten minutes and I will get back to you.",
  "Great, I will mention this at the next stand-up.",
];

const enabled = config.simulateTeam && !config.isProduction;

/** conversation key -> Map(userId -> pending replies) */
const typing = new Map();

export const typingIn = key => {
  const ids = [...(typing.get(key)?.keys() || [])];
  return ids.map(id => typingProfiles.get(id)).filter(Boolean);
};
const typingProfiles = new Map();

const isDemoUser = async id => {
  const row = await one("SELECT id, first_name, last_name, profile_image FROM users WHERE id = $1 AND email LIKE '%@devflow.demo'", [id]);
  if (row) {
    typingProfiles.set(row.id, { id: row.id, firstName: row.first_name, lastName: row.last_name, profileImage: row.profile_image });
  }
  return !!row;
};

const pick = () => REPLIES[Math.floor(Math.random() * REPLIES.length)];

const schedule = (keys, replier, markRead, sendReply) => {
  setTimeout(async () => {
    try {
      await markRead();
      keys.forEach(key => {
        const counts = typing.get(key) || new Map();
        counts.set(replier, (counts.get(replier) || 0) + 1);
        typing.set(key, counts);
      });
      setTimeout(async () => {
        keys.forEach(key => {
          const counts = typing.get(key);
          const left = (counts?.get(replier) || 1) - 1;
          if (left > 0) counts.set(replier, left);
          else counts?.delete(replier);
        });
        await sendReply().catch(err => console.error("demo reply failed:", err.message));
      }, 1800 + Math.random() * 1400);
    } catch (err) {
      console.error("demo reply failed:", err.message);
    }
  }, 500);
};

export const onDirectMessage = async (me, peer) => {
  if (!enabled || !(await isDemoUser(peer))) return;
  const [low, high] = [Math.min(me, peer), Math.max(me, peer)];
  const conversation = await one("SELECT id FROM conversations WHERE user_a_id = $1 AND user_b_id = $2", [low, high]);
  schedule(
    [`dm:${me}:${peer}`],
    peer,
    () => query("UPDATE messages SET is_read = true, read_at = now() WHERE conversation_id = $1 AND receiver_id = $2 AND NOT is_read", [conversation.id, peer]),
    () =>
      query("INSERT INTO messages (conversation_id, sender_id, receiver_id, body) VALUES ($1, $2, $3, $4)", [
        conversation.id,
        peer,
        me,
        pick(),
      ]),
  );
};

export const onChannelMessage = async (channelId, me, body, myName) => {
  if (!enabled) return;
  const members = await query(
    `SELECT u.id, u.first_name, u.last_name FROM chat_channel_members m JOIN users u ON u.id = m.user_id
      WHERE m.channel_id = $1 AND u.id <> $2 AND u.email LIKE '%@devflow.demo'`,
    [channelId, me],
  );
  if (!members.length) return;
  const mentioned = members.find(m => body.includes(`@${`${m.first_name} ${m.last_name}`.trim()}`));
  const replier = mentioned || members[Math.floor(Math.random() * members.length)];
  await isDemoUser(replier.id);
  schedule(
    [`channel:${channelId}`],
    replier.id,
    async () => {},
    () =>
      query("INSERT INTO chat_channel_messages (channel_id, sender_id, body) VALUES ($1, $2, $3)", [
        channelId,
        replier.id,
        mentioned ? `@${myName} got it, I'll take a look now.` : pick(),
      ]),
  );
};
