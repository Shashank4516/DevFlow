/**
 * One-off: copies the data of the old PHP backend (MySQL) into this API's Postgres database.
 *
 *   MYSQL_URL="mysql://user:pass@host:port/dbname" DATABASE_URL="postgres://..." npm run db:import-mysql
 *
 * - Keeps the same ids, so DF-<task id> references in commits and PRs keep working.
 * - Runs in one Postgres transaction: either everything is copied or nothing is.
 * - Refuses to run when the Postgres database already has users (pass --force to wipe it first).
 *
 * Not copied: PHP sessions (everyone signs in again), settings that the PHP backend only kept
 * in sessions, and GitHub tokens (users reconnect GitHub). Passwords did not exist before.
 */
import mysql from "mysql2/promise";
import { pool, tx } from "../src/db.js";
import { migrate } from "../src/migrate.js";

const MYSQL_URL = process.env.MYSQL_URL;
const force = process.argv.includes("--force");

if (!MYSQL_URL) {
  console.error('Set MYSQL_URL, e.g. MYSQL_URL="mysql://root:pass@host:3306/railway"');
  process.exit(1);
}

const splitName = name => {
  const [first = "", ...rest] = String(name || "").trim().split(/\s+/);
  return [first, rest.join(" ")];
};
const json = (raw, fallback) => {
  if (raw == null || raw === "") return fallback;
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
};
const bool = v => v === 1 || v === true || v === "1";

const run = async () => {
  const my = await mysql.createConnection({ uri: MYSQL_URL, dateStrings: false, supportBigNumbers: true, bigNumberStrings: false });
  const tables = new Set((await my.query("SHOW TABLES"))[0].map(r => Object.values(r)[0]));
  const rows = async (table, sql = `SELECT * FROM \`${table}\``) => (tables.has(table) ? (await my.query(sql))[0] : []);

  await migrate({ log: () => {} });
  const existing = (await pool.query("SELECT count(*)::int AS n FROM users")).rows[0].n;
  if (existing && !force) {
    console.error(`Postgres already has ${existing} users. Re-run with --force to wipe it and import again.`);
    process.exit(1);
  }

  const counts = {};
  await tx(async pg => {
    const q = (sql, params) => pg.query(sql, params);
    if (force) {
      await q(`TRUNCATE users, chat_channels, auth_sessions, auth_login_failures, uploads RESTART IDENTITY CASCADE`);
    }
    const insert = async (label, list, fn) => {
      for (const row of list) await fn(row);
      counts[label] = list.length;
    };

    /* Users and their Google / GitHub identities */
    const users = await rows("users");
    const userIds = new Set(users.map(u => Number(u.id)));
    await insert("users", users, async u => {
      const [first, last] = splitName(u.name);
      await q(
        `INSERT INTO users (id, email, first_name, last_name, profile_image, cover_image, profile_tag, last_seen_at, created_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, now()))`,
        [u.id, u.email, first, last, u.profile_image || null, u.cover_image || null, u.profile_tag || null, u.last_seen_at, u.created_at],
      );
      if (u.auth_provider_id && ["google", "github"].includes(u.auth_provider)) {
        await q(
          `INSERT INTO user_identities (user_id, provider, provider_user_id) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [u.id, u.auth_provider, String(u.auth_provider_id)],
        );
      }
    });
    const known = id => userIds.has(Number(id));

    /* Friends: one row per pair; an accepted request wins over a pending or rejected one. */
    const rank = { accepted: 3, pending: 2, rejected: 1 };
    const pairs = new Map();
    for (const fr of await rows("friend_requests")) {
      if (!known(fr.requester_id) || !known(fr.addressee_id) || fr.requester_id === fr.addressee_id) continue;
      const key = [Math.min(fr.requester_id, fr.addressee_id), Math.max(fr.requester_id, fr.addressee_id)].join(":");
      const prev = pairs.get(key);
      if (!prev || rank[fr.status] > rank[prev.status]) pairs.set(key, fr);
    }
    await insert("friend_requests", [...pairs.values()], fr =>
      q(
        `INSERT INTO friend_requests (id, requester_id, addressee_id, status, created_at, updated_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6)`,
        [fr.id, fr.requester_id, fr.addressee_id, fr.status, fr.created_at, fr.updated_at || fr.created_at],
      ),
    );
    const favourites = (await rows("friend_favorites")).filter(f => known(f.user_id) && known(f.friend_id));
    await insert("friend_favorites", favourites, f =>
      q("INSERT INTO friend_favorites (user_id, friend_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [
        f.user_id,
        f.friend_id,
        f.created_at,
      ]),
    );
    const archived = (await rows("friend_dm_archived")).filter(a => known(a.user_id) && known(a.peer_id));
    await insert("friend_dm_archived", archived, a =>
      q("INSERT INTO friend_dm_archived (user_id, peer_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [
        a.user_id,
        a.peer_id,
        a.created_at,
      ]),
    );

    /* Direct messages */
    const conversations = (await rows("conversations")).filter(c => known(c.user_a_id) && known(c.user_b_id) && c.user_a_id !== c.user_b_id);
    const conversationIds = new Set();
    await insert("conversations", conversations, async c => {
      const [a, b] = [Math.min(c.user_a_id, c.user_b_id), Math.max(c.user_a_id, c.user_b_id)];
      const res = await q(
        `INSERT INTO conversations (id, user_a_id, user_b_id, created_at, updated_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_a_id, user_b_id) DO NOTHING RETURNING id`,
        [c.id, a, b, c.created_at, c.updated_at || c.created_at],
      );
      if (res.rowCount) conversationIds.add(Number(c.id));
    });
    const messages = (await rows("messages")).filter(m => conversationIds.has(Number(m.conversation_id)) && known(m.sender_id) && known(m.receiver_id));
    await insert("messages", messages, m =>
      q(
        `INSERT INTO messages (id, conversation_id, sender_id, receiver_id, body, attachments, is_read, is_pinned, pinned_at, created_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)`,
        [m.id, m.conversation_id, m.sender_id, m.receiver_id, m.body || "", JSON.stringify(json(m.attachments_json, [])), bool(m.is_read), bool(m.is_pinned), m.pinned_at, m.created_at],
      ),
    );

    /* Channels */
    const channels = await rows("chat_channels");
    const channelIds = new Set(channels.map(c => Number(c.id)));
    await insert("chat_channels", channels, c =>
      q(
        `INSERT INTO chat_channels (id, name, description, created_by, created_at, updated_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6)`,
        [c.id, c.name, c.description || "", known(c.created_by) ? c.created_by : null, c.created_at, c.updated_at || c.created_at],
      ),
    );
    const channelMembers = (await rows("chat_channel_members")).filter(m => channelIds.has(Number(m.channel_id)) && known(m.user_id));
    await insert("chat_channel_members", channelMembers, m =>
      q("INSERT INTO chat_channel_members (channel_id, user_id, joined_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [
        m.channel_id,
        m.user_id,
        m.joined_at,
      ]),
    );
    const channelMessages = (await rows("chat_channel_messages")).filter(m => channelIds.has(Number(m.channel_id)) && known(m.sender_id));
    await insert("chat_channel_messages", channelMessages, m =>
      q(
        `INSERT INTO chat_channel_messages (id, channel_id, sender_id, body, attachments, is_pinned, pinned_at, created_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
        [m.id, m.channel_id, m.sender_id, m.body || "", JSON.stringify(json(m.attachments_json, [])), bool(m.is_pinned), m.pinned_at, m.created_at],
      ),
    );

    /* Stack / Kanban */
    const projects = (await rows("projects")).filter(p => known(p.owner_id));
    const projectIds = new Set(projects.map(p => Number(p.id)));
    await insert("projects", projects, p =>
      q("INSERT INTO projects (id, owner_id, name, created_at) OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4)", [p.id, p.owner_id, p.name, p.created_at]),
    );
    const members = (await rows("project_members")).filter(m => projectIds.has(Number(m.project_id)) && known(m.user_id));
    await insert("project_members", members, m =>
      q("INSERT INTO project_members (project_id, user_id, role, joined_at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [
        m.project_id,
        m.user_id,
        m.role === "owner" ? "owner" : "member",
        m.joined_at,
      ]),
    );
    // Owners must be members in the new schema (the board lists projects by membership).
    for (const p of projects) {
      await q("INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner') ON CONFLICT DO NOTHING", [p.id, p.owner_id]);
    }
    const COLUMNS = new Set(["todo", "inprogress", "review", "complete"]);
    const tasks = (await rows("project_tasks")).filter(t => projectIds.has(Number(t.project_id)));
    const taskIds = new Set(tasks.map(t => Number(t.id)));
    await insert("project_tasks", tasks, t =>
      q(
        `INSERT INTO project_tasks (id, project_id, title, description, column_key, sort_order, files_count, comments_count, badges, assignee_user_id)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
        [
          t.id,
          t.project_id,
          t.title,
          t.description || "",
          COLUMNS.has(t.column_key) ? t.column_key : "todo",
          t.sort_order || 0,
          t.files_count || 0,
          t.comments_count || 0,
          JSON.stringify(json(t.badges_json, [])),
          t.assignee_user_id && known(t.assignee_user_id) ? t.assignee_user_id : null,
        ],
      ),
    );
    const todos = (await rows("project_task_todos")).filter(t => taskIds.has(Number(t.task_id)));
    await insert("project_task_todos", todos, t =>
      q(
        `INSERT INTO project_task_todos (id, task_id, text, is_done, sort_order, created_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6)`,
        [t.id, t.task_id, t.text, bool(t.is_done), t.sort_order || 0, t.created_at],
      ),
    );
    const repos = (await rows("project_repos")).filter(r => projectIds.has(Number(r.project_id)));
    await insert("project_repos", repos, r =>
      q(
        `INSERT INTO project_repos (id, project_id, repo_full_name, default_branch, sort_order, created_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
        [r.id, r.project_id, r.repo_full_name, r.default_branch || "main", r.sort_order || 0, r.created_at],
      ),
    );

    /* Bookmarks */
    const bookmarks = (await rows("user_bookmarks")).filter(b => known(b.user_id));
    await insert("user_bookmarks", bookmarks, b =>
      q(
        `INSERT INTO user_bookmarks (id, user_id, icon, title, "desc", created_at, updated_at)
         OVERRIDING SYSTEM VALUE VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [b.id, b.user_id, b.icon || "bx bx-pin", b.title, b.desc || "", b.created_at, b.updated_at || b.created_at],
      ),
    );

    /* New rows continue after the imported ids. */
    for (const table of [
      "users", "friend_requests", "conversations", "messages", "chat_channels", "chat_channel_messages",
      "projects", "project_tasks", "project_task_todos", "project_repos", "user_bookmarks",
    ]) {
      await q(`SELECT setval(pg_get_serial_sequence('${table}', 'id'), GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${table}), 1))`);
    }
  });

  await my.end();
  console.log("Imported from MySQL:");
  Object.entries(counts).forEach(([table, n]) => console.log(`  ${table.padEnd(24)} ${n}`));
  console.log("\nUsers sign in again with Google or GitHub. To use email + password they can set one in Settings or use \"Forgot password\".");
};

run()
  .then(() => pool.end())
  .catch(async err => {
    console.error("Import failed, nothing was changed:", err.message);
    await pool.end();
    process.exit(1);
  });
