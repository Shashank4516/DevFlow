/**
 * Loads the showcase sample data (src/seed.js) into Postgres: a team of demo users,
 * their friendships, chats, channels, Kanban projects and bookmarks.
 *
 *   npm run db:seed-demo
 *
 * Every demo account has an @devflow.demo email. Running the script again deletes those
 * accounts (and everything they own) and loads fresh data; real users are never touched.
 * Refuses to run when NODE_ENV=production.
 */
import { config } from "../src/config.js";
import { pool, tx } from "../src/db.js";
import { migrate } from "../src/migrate.js";
import * as seed from "../src/seed.js";

if (config.isProduction) {
  console.error("Refusing to load demo data into a production database.");
  process.exit(1);
}

const DEMO_EMAIL = "%@devflow.demo";

const run = async () => {
  await migrate({ log: () => {} });

  await tx(async client => {
    const q = (sql, params) => client.query(sql, params);

    // Clear the previous demo data.
    await q(
      `DELETE FROM chat_channels WHERE created_by IN (SELECT id FROM users WHERE email LIKE $1)`,
      [DEMO_EMAIL],
    );
    await q("DELETE FROM users WHERE email LIKE $1", [DEMO_EMAIL]);

    /* ─── Users ─────────────────────────────────────────────── */
    const idMap = new Map(); // seed id -> database id
    const addUser = async ({ seedId, email, firstName, lastName, image, title = "", location = "", tag = null }) => {
      const { rows } = await q(
        `INSERT INTO users (email, first_name, last_name, profile_image, title, location, profile_tag, last_seen_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now() - interval '10 minutes') RETURNING id`,
        [email, firstName, lastName, image || null, title, location, tag],
      );
      idMap.set(seedId, rows[0].id);
      return rows[0].id;
    };

    const me = seed.demoMe;
    await addUser({
      seedId: me.id,
      email: me.email,
      firstName: me.firstName,
      lastName: me.lastName,
      image: me.profileImage,
      title: seed.demoBasicDetails.title,
      location: seed.demoBasicDetails.location,
      tag: seed.demoBasicDetails.profileTag,
    });
    await q("UPDATE users SET description = $2, cover_image = $3 WHERE id = $1", [
      idMap.get(me.id),
      seed.demoBasicDetails.description,
      seed.demoBasicDetails.coverImage,
    ]);
    const meId = idMap.get(me.id);

    const friends = seed.demoFriends();
    for (const f of friends) {
      await addUser({
        seedId: f.id,
        email: f.email,
        firstName: f.firstName,
        lastName: f.lastName,
        image: f.profileImage,
        title: f.about,
        location: f.location,
        tag: `${f.firstName.toLowerCase()}#${String(f.id).slice(-4)}`,
      });
    }
    for (const s of seed.demoStrangers()) {
      const [firstName, ...rest] = s.name.split(" ");
      await addUser({
        seedId: s.id,
        email: `${firstName.toLowerCase()}@devflow.demo`,
        firstName,
        lastName: rest.join(" "),
        image: s.profile_image,
        tag: s.profile_tag,
      });
    }
    const id = seedId => idMap.get(Number(seedId));

    // Teammates who were "Active" in the sample show as online for a while.
    await q("UPDATE users SET last_seen_at = now() + interval '30 minutes' WHERE id = ANY($1::bigint[])", [
      friends.filter(f => f.status === "Active").map(f => id(f.id)),
    ]);

    /* ─── Friendships ───────────────────────────────────────── */
    for (const f of friends) {
      await q("INSERT INTO friend_requests (requester_id, addressee_id, status) VALUES ($1, $2, 'accepted')", [meId, id(f.id)]);
      if (f.isFavourite) await q("INSERT INTO friend_favorites (user_id, friend_id) VALUES ($1, $2)", [meId, id(f.id)]);
      if (f.isArchived) await q("INSERT INTO friend_dm_archived (user_id, peer_id) VALUES ($1, $2)", [meId, id(f.id)]);
    }
    for (const p of seed.demoPendingRequests()) {
      await q("INSERT INTO friend_requests (requester_id, addressee_id, created_at) VALUES ($1, $2, $3)", [id(p.user_id), meId, p.created_at]);
    }

    /* ─── Messages ──────────────────────────────────────────── */
    const attachmentsOf = m => [
      ...(m.image || []).map(img => ({ url: img.downloadLink, type: "image", name: "image.jpg", size: 0, mimeType: "image/jpeg" })),
      ...(m.attachments || []).map(a => ({ url: a.downloadLink, type: a.type, name: a.name, size: 0, mimeType: a.mimeType })),
    ];

    const unread = new Map(friends.map(f => [f.id, f.meta?.unRead || 0]));
    for (const [peerSeedId, messages] of Object.entries(seed.demoDmMessages())) {
      const peer = id(peerSeedId);
      const [low, high] = [Math.min(meId, peer), Math.max(meId, peer)];
      const { rows } = await q("INSERT INTO conversations (user_a_id, user_b_id) VALUES ($1, $2) RETURNING id", [low, high]);
      // The last N incoming messages stay unread, matching the sample badges.
      let unreadLeft = unread.get(Number(peerSeedId)) || 0;
      const reversed = [...messages].reverse().map(m => {
        const incoming = Number(m.meta.sender) !== me.id;
        const read = !(incoming && unreadLeft > 0);
        if (incoming && unreadLeft > 0) unreadLeft -= 1;
        return { ...m, read };
      });
      for (const m of reversed.reverse()) {
        await q(
          `INSERT INTO messages (conversation_id, sender_id, receiver_id, body, attachments, is_read, is_pinned, pinned_at, created_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)`,
          [rows[0].id, id(m.meta.sender), id(m.meta.receiver), m.text, JSON.stringify(attachmentsOf(m)), m.read, m.isPinned, m.pinnedAt, m.time],
        );
      }
    }

    const channelMessages = seed.demoChannelMessages();
    const channelIds = new Map(); // seed channel id -> database id
    for (const channel of seed.demoChannels()) {
      const { rows } = await q(
        "INSERT INTO chat_channels (name, description, created_by) VALUES ($1, $2, $3) RETURNING id",
        [channel.name, channel.description, meId],
      );
      channelIds.set(channel.id, rows[0].id);
      for (const memberId of channel.memberIds) {
        await q("INSERT INTO chat_channel_members (channel_id, user_id) VALUES ($1, $2)", [rows[0].id, id(memberId)]);
      }
      for (const m of channelMessages[channel.id] || []) {
        await q(
          `INSERT INTO chat_channel_messages (channel_id, sender_id, body, attachments, is_pinned, pinned_at, created_at)
           VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)`,
          [rows[0].id, id(m.meta.sender), m.text, JSON.stringify(attachmentsOf(m)), m.isPinned, m.pinnedAt, m.time],
        );
      }
    }

    /* ─── Projects ──────────────────────────────────────────── */
    const projectIds = new Map(); // seed project id -> database id
    const taskIds = new Map(); // seed task id -> database id
    for (const project of seed.demoProjects()) {
      const { rows } = await q("INSERT INTO projects (owner_id, name) VALUES ($1, $2) RETURNING id", [id(project.owner_id), project.name]);
      const projectId = rows[0].id;
      projectIds.set(project.id, projectId);
      for (const m of project.members) {
        await q("INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)", [projectId, id(m.user_id), m.role]);
      }
      for (const [i, repo] of project.repos.entries()) {
        await q("INSERT INTO project_repos (project_id, repo_full_name, default_branch, sort_order) VALUES ($1, $2, $3, $4)", [
          projectId,
          repo.repo_full_name,
          repo.default_branch,
          i,
        ]);
      }
      for (const [order, task] of project.tasks.entries()) {
        const t = await q(
          `INSERT INTO project_tasks (project_id, title, description, column_key, sort_order, files_count, comments_count, badges, assignee_user_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9) RETURNING id`,
          [projectId, task.title, task.description, task.column, order, task.files, task.comments, JSON.stringify(task.badges), task.assignee ? id(task.assignee) : null],
        );
        taskIds.set(task.id, t.rows[0].id);
        for (const [i, todo] of task.todos.entries()) {
          await q("INSERT INTO project_task_todos (task_id, text, is_done, sort_order) VALUES ($1, $2, $3, $4)", [t.rows[0].id, todo.text, todo.is_done, i]);
        }
      }
    }

    for (const c of seed.demoTaskComments()) {
      await q("INSERT INTO project_task_comments (task_id, project_id, author_id, body, created_at) VALUES ($1, $2, $3, $4, $5)", [
        taskIds.get(c.taskId) ?? null,
        projectIds.get(c.projectId) ?? null,
        id(c.authorId),
        c.text,
        c.created_at,
      ]);
    }

    for (const e of seed.demoTaskEvents()) {
      await q("INSERT INTO project_task_events (task_id, actor_id, type, data, created_at) VALUES ($1, $2, $3, $4::jsonb, $5)", [
        taskIds.get(e.taskId),
        e.actorId && id(e.actorId),
        e.type,
        JSON.stringify({ ...e.data, ...(e.data.userId && { userId: id(e.data.userId) }) }),
        e.created_at,
      ]);
    }

    /* ─── Notifications ─────────────────────────────────────── */
    // Sample ids ("DF-107", channel "501", project 101) become the real database ids,
    // so clicking a notification opens the right task, channel or project.
    const realCode = code => {
      const seedTask = Number(String(code).replace(/^DF-/, ""));
      return taskIds.has(seedTask) ? `DF-${taskIds.get(seedTask)}` : code;
    };
    for (const n of seed.demoNotifications()) {
      const data = {
        ...(n.task && { task: { ...n.task, code: realCode(n.task.code) } }),
        ...(n.commit && { commit: { ...n.commit, message: n.commit.message.replace(/DF-\d+/g, realCode) } }),
        ...(n.channelId && { channelId: channelIds.get(n.channelId) }),
        ...(n.projectId && { projectId: projectIds.get(n.projectId) }),
      };
      await q(
        `INSERT INTO notifications (user_id, actor_id, type, text, quote, data, read_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [meId, id(n.actorId), n.type, n.text, n.quote || null, JSON.stringify(data), n.readByDefault ? n.time : null, n.time],
      );
    }

    /* ─── Bookmarks ─────────────────────────────────────────── */
    for (const b of seed.demoBookmarks().reverse()) {
      await q(`INSERT INTO user_bookmarks (user_id, icon, title, "desc") VALUES ($1, $2, $3, $4)`, [meId, b.icon, b.title, b.desc]);
    }
  });

  const { rows } = await pool.query(
    `SELECT (SELECT count(*) FROM users WHERE email LIKE $1)::int AS users,
            (SELECT count(*) FROM messages)::int + (SELECT count(*) FROM chat_channel_messages)::int AS messages,
            (SELECT count(*) FROM project_tasks)::int AS tasks,
            (SELECT count(*) FROM notifications)::int AS notifications`,
    [DEMO_EMAIL],
  );
  console.log(
    `Demo data loaded: ${rows[0].users} users, ${rows[0].messages} messages, ${rows[0].tasks} tasks, ${rows[0].notifications} notifications.`,
  );
  console.log(`Sign in as ${seed.demoMe.email} (set DEMO_LOGIN=true to accept any password).`);
};

run()
  .then(() => pool.end())
  .catch(async err => {
    console.error(err);
    await pool.end();
    process.exit(1);
  });
