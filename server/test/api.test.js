import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { ORIGIN, befriend, client, pool, resetDatabase, signUp, startServer } from "./helpers.js";
import { sha256 } from "../src/lib/crypto.js";

let server;
let base;

before(async () => {
  await resetDatabase();
  ({ server, base } = await startServer());
});

after(async () => {
  server.close();
  await pool.end();
});

// 1x1 transparent PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/* ─── Accounts and sessions ────────────────────────────────── */

describe("email + password accounts", () => {
  it("validates sign-up input", async () => {
    const c = client(base);
    assert.equal((await c.post("/post-jwt-register", { email: "not-an-email", password: "longenough1" })).status, 400);
    assert.equal((await c.post("/post-jwt-register", { email: "short@x.io", password: "short" })).status, 400);
  });

  it("rejects a second account with the same email, whatever its case", async () => {
    await signUp(base, "Ada Lovelace", "ada@example.com");
    const dup = await client(base).post("/post-jwt-register", { email: "ADA@example.com", password: "another-password" });
    assert.equal(dup.status, 409);
  });

  it("gives the same answer for an unknown email and a wrong password", async () => {
    const c = client(base);
    const wrong = await c.post("/post-jwt-login", { email: "ada@example.com", password: "wrong-password" });
    const unknown = await c.post("/post-jwt-login", { email: "nobody@example.com", password: "wrong-password" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(wrong.data, unknown.data);
  });

  it("signs in, sets a safe cookie, and never returns the password hash", async () => {
    const c = client(base);
    assert.equal((await c.get("/auth/me.php")).status, 401);
    const login = await c.post("/post-jwt-login", { email: "ada@example.com", password: "correct-horse-battery" });
    assert.equal(login.status, 200);
    assert.equal(login.data.firstName, "Ada");
    const cookie = login.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    const me = await c.get("/auth/me.php");
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, "ada@example.com");
    assert.match(me.data.basicDetails.profileTag, /^adalovelace#\d{4}$/);
    assert.ok(!JSON.stringify(me.data).includes("scrypt"));
  });

  it("issues a new session id at sign-in (no session fixation)", async () => {
    const c = client(base);
    await c.post("/post-jwt-login", { email: "ada@example.com", password: "correct-horse-battery" });
    const first = c.cookie;
    await c.post("/post-jwt-login", { email: "ada@example.com", password: "correct-horse-battery" });
    assert.notEqual(c.cookie, first);
  });

  it("logs out", async () => {
    const { c } = await signUp(base, "Logout Test", "logout@example.com");
    assert.equal((await c.post("/auth/logout.php")).status, 200);
    assert.equal((await c.get("/auth/me.php")).status, 401);
  });

  it("changes the password and signs out other devices", async () => {
    const { c: laptop } = await signUp(base, "Grace Hopper", "grace@example.com");
    const phone = client(base);
    await phone.post("/post-jwt-login", { email: "grace@example.com", password: "correct-horse-battery" });

    const wrongOld = await laptop.put("/user-change-password", { oldPassword: "nope", password: "new-password-123" });
    assert.equal(wrongOld.status, 400);
    const changed = await laptop.put("/user-change-password", { oldPassword: "correct-horse-battery", password: "new-password-123" });
    assert.equal(changed.status, 200);

    assert.equal((await laptop.get("/auth/me.php")).status, 200, "this device stays signed in");
    assert.equal((await phone.get("/auth/me.php")).status, 401, "other devices are signed out");
    const relogin = await client(base).post("/post-jwt-login", { email: "grace@example.com", password: "new-password-123" });
    assert.equal(relogin.status, 200);
  });

  it("resets a forgotten password with a single-use token", async () => {
    const { id } = await signUp(base, "Reset Me", "reset@example.com");
    const c = client(base);
    assert.equal((await c.post("/jwt-forget-pwd", { email: "reset@example.com" })).status, 200);
    assert.equal((await c.post("/jwt-forget-pwd", { email: "unknown@example.com" })).status, 200, "same answer for unknown emails");

    // The real token is only emailed; plant a known one the same way the server stores it.
    const token = "known-test-token";
    await pool.query("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '1 hour')", [
      sha256(token),
      id,
    ]);
    assert.equal((await c.post("/auth/reset-password", { token, password: "brand-new-pass" })).status, 200);
    assert.equal((await c.post("/auth/reset-password", { token, password: "again-new-pass" })).status, 400, "single use");
    assert.equal((await c.post("/post-jwt-login", { email: "reset@example.com", password: "brand-new-pass" })).status, 200);

    const expired = "expired-token";
    await pool.query("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, now() - interval '1 minute')", [
      sha256(expired),
      id,
    ]);
    assert.equal((await c.post("/auth/reset-password", { token: expired, password: "whatever-pass" })).status, 400);
  });
});

/* ─── Cross-site protection ────────────────────────────────── */

describe("cross-site requests", () => {
  it("blocks writes from another origin (CSRF)", async () => {
    const { c } = await signUp(base, "Csrf Target", "csrf@example.com");
    const evil = await c.post("/api/projects/create.php", { name: "pwned" }, { Origin: "https://evil.example" });
    assert.equal(evil.status, 403);
    const own = await c.post("/api/projects/create.php", { name: "mine" });
    assert.equal(own.status, 200);
  });

  it("only grants CORS to allowed origins", async () => {
    const ok = await fetch(`${base}/health`, { headers: { Origin: ORIGIN } });
    assert.equal(ok.headers.get("access-control-allow-origin"), ORIGIN);
    assert.equal(ok.headers.get("access-control-allow-credentials"), "true");
    const evil = await fetch(`${base}/health`, { headers: { Origin: "https://evil.example" } });
    assert.equal(evil.headers.get("access-control-allow-origin"), null);
  });
});

/* ─── Friends, DMs, channels ───────────────────────────────── */

describe("friends and messages", () => {
  let alice;
  let bob;
  let carol;

  before(async () => {
    alice = await signUp(base, "Alice Adams", "alice@example.com");
    bob = await signUp(base, "Bob Brown", "bob@example.com");
    carol = await signUp(base, "Carol Clark", "carol@example.com");
  });

  it("does not let strangers message each other", async () => {
    const res = await alice.c.post("/api/messages/send.php", { to_user_id: bob.id, text: "hi" });
    assert.equal(res.status, 403);
  });

  it("only lets the addressee answer a friend request", async () => {
    const sent = await alice.c.post("/api/friends/request.php", { target_user_id: bob.id });
    assert.equal(sent.data.status, "pending");
    const statuses = await bob.c.get(`/api/friends/statuses.php?ids=${alice.id}`);
    assert.equal(statuses.data.statuses[alice.id].status, "incoming_pending");
    const self = await alice.c.post("/api/friends/respond.php", { request_id: sent.data.request_id, action: "accept" });
    assert.equal(self.status, 403);
    const pending = await bob.c.get("/api/friends/pending.php");
    assert.equal(pending.data.pending[0].name, "Alice Adams");
    const ok = await bob.c.post("/api/friends/respond.php", { request_id: sent.data.request_id, action: "accept" });
    assert.equal(ok.data.status, "accepted");
  });

  it("sends a DM with unread count, preview and read receipts", async () => {
    const sent = await alice.c.post("/api/messages/send.php", { to_user_id: bob.id, text: "Hello Bob" });
    assert.equal(sent.status, 200);
    assert.equal(sent.data.message.text, "Hello Bob");
    assert.equal(sent.data.message.meta.read, false);
    assert.equal(sent.data.message.meta.readAt, undefined);

    const bobsList = await bob.c.get("/api/friends/accepted.php");
    const fromAlice = bobsList.data.find(f => f.id === alice.id);
    assert.equal(fromAlice.meta.unRead, 1);
    assert.equal(fromAlice.lastMessage.text, "Hello Bob");
    assert.equal(fromAlice.lastMessage.fromMe, false);
    assert.equal(fromAlice.email, undefined, "friends' emails are not exposed");

    await bob.c.get(`/api/messages/list.php?with_user_id=${alice.id}`);
    const thread = await alice.c.get(`/api/messages/list.php?with_user_id=${bob.id}`);
    const seen = thread.data.messages.at(-1).meta;
    assert.equal(seen.read, true);
    assert.ok(Math.abs(Date.now() - new Date(seen.readAt).getTime()) < 60_000, "says when it was seen");

    // Opening the chat again does not move the time.
    await bob.c.get(`/api/messages/list.php?with_user_id=${alice.id}`);
    await bob.c.put(`/read-conversation/${alice.id}`, {});
    const again = await alice.c.get(`/api/messages/list.php?with_user_id=${bob.id}`);
    assert.equal(again.data.messages.at(-1).meta.readAt, seen.readAt);
  });

  it("does not let a third person read the conversation", async () => {
    const res = await carol.c.get(`/api/messages/list.php?with_user_id=${alice.id}`);
    assert.equal(res.status, 403);
  });

  it("refuses attachments that are not files uploaded here", async () => {
    const bad = await alice.c.post("/api/messages/send.php", {
      to_user_id: bob.id,
      attachments: [{ url: "javascript:alert(1)", type: "file", name: "x" }],
    });
    assert.equal(bad.status, 400);
    const external = await alice.c.post("/api/messages/send.php", {
      to_user_id: bob.id,
      attachments: [{ url: "https://evil.example/x.exe", type: "file", name: "x" }],
    });
    assert.equal(external.status, 400);
  });

  it("toggles favourites and archive per user", async () => {
    const fav = await alice.c.post("/api/friends/favorite_toggle.php", { target_user_id: bob.id });
    assert.equal(fav.data.is_favourite, true);
    assert.equal((await alice.c.get("/api/friends/favorites.php")).data.length, 1);
    assert.equal((await bob.c.get("/api/friends/favorites.php")).data.length, 0);
    const arc = await alice.c.post("/api/friends/archive_toggle.php", { target_user_id: bob.id });
    assert.equal(arc.data.isArchived, true);
    assert.equal((await alice.c.get("/api/friends/archived_list.php")).data[0].id, bob.id);
    await alice.c.post("/api/friends/archive_toggle.php", { target_user_id: bob.id });
  });

  it("finds people by name or exact email, never by partial email", async () => {
    const byName = await carol.c.get("/api/search/profiles.php?q=alice");
    assert.equal(byName.data[0].id, alice.id);
    const exact = await carol.c.get("/api/search/profiles.php?q=bob@example.com");
    assert.equal(exact.data[0].id, bob.id);
    const partial = await carol.c.get("/api/search/profiles.php?q=example.com");
    assert.equal(partial.data.length, 0);
  });

  it("creates channels with friends only and keeps outsiders out", async () => {
    const withStranger = await alice.c.post("/api/channels/create.php", { name: "team", members: [carol.id] });
    assert.equal(withStranger.status, 403);
    const created = await alice.c.post("/api/channels/create.php", { name: "team", description: "core", members: [bob.id] });
    assert.equal(created.status, 200);

    const list = await bob.c.get("/api/channels/list.php");
    assert.equal(list.data[0].name, "team");
    assert.equal(list.data[0].memberCount, 2);
    const channelId = list.data[0].id;

    const msg = await bob.c.post("/api/channels/messages_send.php", { channel_id: channelId, text: "hi team" });
    assert.equal(msg.data.message.meta.userData.firstName, "Bob");
    assert.equal((await carol.c.get(`/api/channels/messages_list.php?channel_id=${channelId}`)).status, 403);
    assert.equal((await carol.c.post("/api/channels/messages_send.php", { channel_id: channelId, text: "let me in" })).status, 403);
  });
});

/* ─── Uploads ──────────────────────────────────────────────── */

describe("uploads", () => {
  let user;
  before(async () => {
    user = await signUp(base, "Up Loader", "uploader@example.com");
  });

  const upload = (bytes, name, type) => {
    const form = new FormData();
    form.append("file", new Blob([bytes], { type }), name);
    form.append("kind", "file");
    return user.c.post("/api/messages/upload.php", form);
  };

  it("stores a real image and serves it safely", async () => {
    const res = await upload(PNG, "dot.png", "image/png");
    assert.equal(res.status, 200);
    assert.equal(res.data.attachment.mimeType, "image/png");
    const file = await fetch(`${base}${new URL(res.data.attachment.url).pathname}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get("content-type"), "image/png");
    assert.equal(file.headers.get("x-content-type-options"), "nosniff");
    assert.match(file.headers.get("content-security-policy"), /sandbox/);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), PNG);
  });

  it("rejects an HTML page pretending to be an image", async () => {
    const res = await upload(Buffer.from("<script>alert(1)</script>"), "evil.png", "image/png");
    assert.equal(res.status, 415);
  });

  it("keeps non-ASCII file names working", async () => {
    const res = await upload(Buffer.from("%PDF-1.4 test"), "résumé.pdf", "application/pdf");
    assert.equal(res.status, 200);
    const file = await fetch(`${base}${new URL(res.data.attachment.url).pathname}`);
    assert.equal(file.status, 200);
    assert.match(file.headers.get("content-disposition"), /filename\*=UTF-8''r%C3%A9sum%C3%A9\.pdf/);
  });

  it("updates the profile photo from a data URL", async () => {
    const res = await user.c.post("/api/profile/update.php", { avatar: `data:image/png;base64,${PNG.toString("base64")}` });
    assert.equal(res.status, 200);
    assert.match(res.data.profile, /\/uploads\/[0-9a-f-]{36}$/);
    const me = await user.c.get("/auth/me.php");
    assert.equal(me.data.user.profileImage, res.data.profile);
  });
});

/* ─── Stack / Kanban ───────────────────────────────────────── */

describe("projects", () => {
  let owner;
  let friend;
  let outsider;
  let projectId;

  before(async () => {
    owner = await signUp(base, "Olivia Owner", "owner@example.com");
    friend = await signUp(base, "Fred Friend", "fred@example.com");
    outsider = await signUp(base, "Oscar Outsider", "oscar@example.com");
    await befriend(owner, friend);
    projectId = (await owner.c.post("/api/projects/create.php", { name: "Launch" })).data.project.id;
  });

  it("keeps non-members out", async () => {
    assert.equal((await outsider.c.get(`/api/projects/board.php?project_id=${projectId}`)).status, 403);
    assert.equal((await outsider.c.post("/api/projects/task_create.php", { project_id: projectId, title: "x" })).status, 403);
    assert.deepEqual((await outsider.c.get("/api/projects/list.php")).data.projects, []);
  });

  it("invites friends only, and only once", async () => {
    assert.equal((await owner.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: outsider.id })).status, 400);
    assert.equal((await owner.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: friend.id })).status, 200);
    assert.equal((await owner.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: friend.id })).status, 409);
    const members = await friend.c.get(`/api/projects/members.php?project_id=${projectId}`);
    assert.deepEqual(members.data.members.map(m => m.role), ["owner", "member"]);
  });

  it("creates, assigns, moves and tracks tasks", async () => {
    const badAssignee = await owner.c.post("/api/projects/task_create.php", {
      project_id: projectId,
      title: "Nope",
      assignee_user_id: outsider.id,
    });
    assert.equal(badAssignee.status, 400);

    const created = await owner.c.post("/api/projects/task_create.php", {
      project_id: projectId,
      title: "Write docs",
      assignee_user_id: friend.id,
    });
    assert.equal(created.data.task.assignee.name, "Fred Friend");
    const taskId = created.data.task.id;

    assert.equal((await friend.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: taskId, column_key: "done" })).status, 400);
    assert.equal((await friend.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: taskId, column_key: "review" })).status, 200);

    const todo = await friend.c.post("/api/projects/task_todos_create.php", { project_id: projectId, task_id: taskId, text: "Outline" });
    await friend.c.post("/api/projects/task_todos_create.php", { project_id: projectId, task_id: taskId, text: "Draft" });
    const toggled = await friend.c.post("/api/projects/task_todos_toggle.php", {
      project_id: projectId,
      task_id: taskId,
      todo_id: todo.data.todo.id,
      is_done: true,
    });
    assert.deepEqual(toggled.data.progress, { done: 1, total: 2 });

    const counts = await owner.c.get(`/api/projects/category_counts.php?project_id=${projectId}`);
    assert.deepEqual(counts.data.counts, { todo: 0, inprogress: 0, review: 1, complete: 0 });
    const suggestion = await owner.c.get(`/api/projects/suggest_assignee.php?project_id=${projectId}`);
    assert.equal(suggestion.data.suggested_user_id, owner.id);
  });

  it("saves labels, tidied up", async () => {
    const created = await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Labelled", badges: [" Feature ", "feature", "Bug"] });
    assert.deepEqual(created.data.task.badges, [{ label: "Feature" }, { label: "Bug" }]);
    const ids = { project_id: projectId, task_id: created.data.task.id };
    const updated = await friend.c.post("/api/projects/task_update.php", { ...ids, badges: ["UI/UX"] });
    assert.deepEqual(updated.data.task.badges, [{ label: "UI/UX" }]);
    const renamed = await friend.c.post("/api/projects/task_update.php", { ...ids, title: "Renamed" });
    assert.deepEqual(renamed.data.task.badges, [{ label: "UI/UX" }], "other edits keep the labels");

    for (const badges of ["Bug", ["x".repeat(31)], [""], Array.from({ length: 11 }, (_, i) => `l${i}`)]) {
      assert.equal((await owner.c.post("/api/projects/task_update.php", { ...ids, badges })).status, 400);
    }
  });

  it("takes comments on the board itself, without a task", async () => {
    const create = (who, body) => who.c.post("/api/projects/task_comments_create.php", { project_id: projectId, ...body });
    assert.equal((await create(outsider, { text: "hi" })).status, 403);
    const made = await create(owner, { text: "@Fred Friend standup in five" });
    assert.equal(made.status, 200);
    const everywhere = (await friend.c.get(`/api/projects/comments_list.php?project_id=${projectId}`)).data.comments;
    assert.deepEqual(everywhere.filter(c => c.task_id === null).map(c => c.text), ["@Fred Friend standup in five"]);

    const { notifications } = (await friend.c.get("/api/notifications/list.php")).data;
    const mention = notifications.find(n => n.quote === "@Fred Friend standup in five");
    assert.equal(mention.type, "mention");
    assert.equal(mention.projectId, projectId);
    assert.equal(mention.task, undefined);

    const remove = (who, project) =>
      who.c.post("/api/projects/task_comments_delete.php", { project_id: project, comment_id: made.data.comment.id });
    const other = (await outsider.c.post("/api/projects/create.php", { name: "Elsewhere" })).data.project.id;
    assert.equal((await remove(outsider, other)).status, 404);
    assert.equal((await remove(friend, projectId)).status, 403);
    assert.equal((await remove(owner, projectId)).status, 200);
  });

  it("keeps comments within the project, and lets only the author or an owner delete them", async () => {
    const task = (await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Discuss" })).data.task;
    const ids = { project_id: projectId, task_id: task.id };
    const list = () => owner.c.get(`/api/projects/task_comments_list.php?project_id=${projectId}&task_id=${task.id}`);
    const countOnBoard = async () =>
      (await owner.c.get(`/api/projects/board.php?project_id=${projectId}`)).data.tasks.find(t => t.id === task.id).comments;

    assert.equal((await outsider.c.post("/api/projects/task_comments_create.php", { ...ids, text: "hi" })).status, 403);
    assert.equal((await outsider.c.get(`/api/projects/task_comments_list.php?project_id=${projectId}&task_id=${task.id}`)).status, 403);
    assert.equal((await owner.c.post("/api/projects/task_comments_create.php", { ...ids, text: "   " })).status, 400);
    assert.equal((await owner.c.post("/api/projects/task_comments_create.php", { ...ids, text: "x".repeat(2001) })).status, 400);

    const mine = (await owner.c.post("/api/projects/task_comments_create.php", { ...ids, text: "First" })).data.comment;
    const theirs = (await friend.c.post("/api/projects/task_comments_create.php", { ...ids, text: "<b>Second</b>" })).data.comment;
    assert.equal(theirs.author.name, "Fred Friend");
    assert.deepEqual((await list()).data.comments.map(c => c.text), ["First", "<b>Second</b>"]);
    assert.equal(await countOnBoard(), 2);

    // All of the project's comments at once, for its members only.
    const everywhere = `/api/projects/comments_list.php?project_id=${projectId}`;
    const all = (await friend.c.get(everywhere)).data.comments.filter(c => c.task_id === task.id);
    assert.deepEqual(all.map(c => [c.text, c.author.name]), [["First", "Olivia Owner"], ["<b>Second</b>", "Fred Friend"]]);
    assert.equal((await outsider.c.get(everywhere)).status, 403);

    // A comment can't be reached through someone else's project, or another task.
    const other = (await outsider.c.post("/api/projects/create.php", { name: "Other" })).data.project.id;
    const otherTask = (await outsider.c.post("/api/projects/task_create.php", { project_id: other, title: "x" })).data.task.id;
    assert.equal((await outsider.c.post("/api/projects/task_comments_delete.php", { project_id: other, task_id: otherTask, comment_id: mine.id })).status, 404);

    assert.equal((await friend.c.post("/api/projects/task_comments_delete.php", { ...ids, comment_id: mine.id })).status, 403);
    assert.equal((await owner.c.post("/api/projects/task_comments_delete.php", { ...ids, comment_id: theirs.id })).status, 200);
    assert.equal((await owner.c.post("/api/projects/task_comments_delete.php", { ...ids, comment_id: theirs.id })).status, 404);
    assert.equal(await countOnBoard(), 1);
  });

  it("keeps a history of what really changed on a task", async () => {
    const task = (await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "History", badges: ["Bug"] })).data.task;
    const ids = { project_id: projectId, task_id: task.id };
    const post = (who, path, body) => who.c.post(`/api/projects/${path}.php`, { ...ids, ...body });
    await post(friend, "task_move", { column_key: "inprogress" });
    await post(friend, "task_move", { column_key: "inprogress" });
    await post(owner, "task_update", { assignee_user_id: friend.id });
    await post(owner, "task_update", { assignee_user_id: friend.id, title: "History 2" });
    await post(owner, "task_update", { badges: ["Feature"] });
    await post(owner, "task_update", { badges: ["Feature"] });
    await post(owner, "task_update", { assignee_user_id: null });
    const todo = (await post(owner, "task_todos_create", { text: "Step" })).data.todo;
    await post(friend, "task_todos_toggle", { todo_id: todo.id, is_done: true });
    await post(friend, "task_todos_toggle", { todo_id: todo.id, is_done: true });

    const { events } = (await owner.c.get(`/api/projects/task_comments_list.php?project_id=${projectId}&task_id=${task.id}`)).data;
    assert.deepEqual(
      events.map(e => [e.type, e.actor.user_id, e.data]),
      [
        ["created", owner.id, {}],
        ["moved", friend.id, { from: "todo", to: "inprogress" }],
        ["assigned", owner.id, { userId: friend.id, name: "Fred Friend" }],
        ["labels", owner.id, { added: ["Feature"], removed: ["Bug"] }],
        ["assigned", owner.id, { userId: null, name: null }],
        ["subtask", friend.id, { text: "Step", done: true }],
      ],
    );
  });

  it("lets only owners link repositories", async () => {
    const repos = [{ repo_full_name: "acme/launch", default_branch: "main" }];
    assert.equal((await friend.c.post("/api/projects/repos_config.php", { project_id: projectId, repos })).status, 403);
    assert.equal((await owner.c.post("/api/projects/repos_config.php", { project_id: projectId, repos: [{ repo_full_name: "../../etc" }] })).status, 400);
    const ok = await owner.c.post("/api/projects/repos_config.php", { project_id: projectId, repos });
    assert.equal(ok.data.repos[0].repo_full_name, "acme/launch");
  });

  it("moves cards forward from signed GitHub webhooks only", async () => {
    const task = await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Ship it" });
    const id = task.data.task.id;
    const send = (body, secret) => {
      const raw = JSON.stringify(body);
      const signature = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
      return fetch(`${base}/api/github/webhook.php`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GitHub-Event": "pull_request", "X-Hub-Signature-256": signature },
        body: raw,
      });
    };
    const merged = { action: "closed", repository: { full_name: "acme/launch" }, pull_request: { title: `DF-${id} ship`, merged: true } };

    assert.equal((await send(merged, "wrong-secret")).status, 401);
    const res = await send(merged, "test-webhook-secret");
    assert.equal(res.status, 200);
    const board = await owner.c.get(`/api/projects/board.php?project_id=${projectId}`);
    assert.equal(board.data.tasks.find(t => t.id === id).column_key, "complete");

    const { events } = (await owner.c.get(`/api/projects/task_comments_list.php?project_id=${projectId}&task_id=${id}`)).data;
    assert.deepEqual([events.at(-1).type, events.at(-1).actor, events.at(-1).data.github, events.at(-1).data.to], ["moved", null, true, "complete"]);

    // Never moves a card backwards.
    await send({ ...merged, action: "opened", pull_request: { title: `DF-${id}`, draft: false } }, "test-webhook-secret");
    const again = await owner.c.get(`/api/projects/board.php?project_id=${projectId}`);
    assert.equal(again.data.tasks.find(t => t.id === id).column_key, "complete");
  });
});

/* ─── Settings and bookmarks ───────────────────────────────── */

describe("settings and bookmarks", () => {
  it("saves settings to the database, not the session", async () => {
    const { c } = await signUp(base, "Set Tings", "settings@example.com");
    await c.put("/update-user-settings.php", { field: "theme", value: { image: "bgimg-radio2" } });
    await c.put("/update-user-settings.php", {
      field: "basicDetails",
      value: { firstName: "Settled", location: "Pune", email: "hijack@example.com" },
    });
    assert.equal((await c.put("/update-user-settings.php", { field: "isAdmin", value: true })).status, 400);

    const fresh = client(base);
    await fresh.post("/post-jwt-login", { email: "settings@example.com", password: "correct-horse-battery" });
    const settings = await fresh.get("/user-settings.php");
    assert.equal(settings.data.theme.image, "bgimg-radio2");
    assert.equal(settings.data.basicDetails.firstName, "Settled");
    assert.equal(settings.data.basicDetails.location, "Pune");
    assert.equal(settings.data.basicDetails.email, "settings@example.com", "email cannot be changed here");
  });

  it("keeps bookmarks private to their owner", async () => {
    const a = await signUp(base, "Book Keeper", "books@example.com");
    const b = await signUp(base, "Book Thief", "thief@example.com");
    const created = await a.c.post("/api/bookmarks/create.php", { title: "Spec", desc: "v2" });
    assert.equal((await b.c.get("/api/bookmarks/list.php")).data.length, 0);
    assert.equal((await b.c.del(`/api/bookmarks/delete.php/${created.data.id}`)).status, 404);
    assert.equal((await a.c.del(`/api/bookmarks/delete.php/${created.data.id}`)).status, 200);
  });
});

/* ─── Notifications ────────────────────────────────────────── */

describe("notifications", () => {
  let lead;
  let dev;
  let projectId;
  const feed = async user => (await user.c.get("/api/notifications/list.php")).data;

  before(async () => {
    lead = await signUp(base, "Lena Lead", "lena@example.com");
    dev = await signUp(base, "Dan Dev", "dan@example.com");
    await befriend(lead, dev);
    projectId = (await lead.c.post("/api/projects/create.php", { name: "Notify" })).data.project.id;
  });

  it("tells people they were added to a project or a channel", async () => {
    await lead.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: dev.id });
    await lead.c.post("/api/channels/create.php", { name: "release", members: [dev.id] });
    const { notifications } = await feed(dev);
    const project = notifications.find(n => n.type === "project_added");
    const channel = notifications.find(n => n.type === "channel_added");
    assert.equal(project.actor.name, "Lena Lead");
    assert.equal(project.projectId, projectId);
    assert.equal(channel.text, "added you to #release");
    assert.ok(channel.channelId);
    assert.equal((await feed(lead)).notifications.length, 0, "nobody is notified about their own actions");
  });

  it("notifies the assignee and asks owners to review", async () => {
    const task = (await lead.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Ship", assignee_user_id: dev.id }))
      .data.task;
    const assigned = (await feed(dev)).notifications.find(n => n.type === "task_assigned");
    assert.deepEqual(assigned.task, { code: `DF-${task.id}`, title: "Ship", status: "To Do" });

    await dev.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: task.id, column_key: "review" });
    await dev.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: task.id, column_key: "review" });
    const reviews = (await feed(lead)).notifications.filter(n => n.type === "review_requested");
    assert.equal(reviews.length, 1, "only when the task enters Review");
    assert.equal(reviews[0].task.status, "Review");
  });

  it("notifies people mentioned in a channel", async () => {
    const channelId = (await dev.c.get("/api/channels/list.php")).data.find(c => c.name === "release").id;
    await dev.c.post("/api/channels/messages_send.php", { channel_id: channelId, text: "@Lena Lead can you check this?" });
    const mention = (await feed(lead)).notifications.find(n => n.type === "mention");
    assert.equal(mention.quote, "@Lena Lead can you check this?");
    assert.equal(mention.channelId, String(channelId));
  });

  it("tells the mentioned, the assignee and earlier commenters about a comment, once each", async () => {
    const task = (await lead.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Talk", assignee_user_id: dev.id })).data.task;
    const say = (who, text) => who.c.post("/api/projects/task_comments_create.php", { project_id: projectId, task_id: task.id, text });
    const about = async who => (await feed(who)).notifications.filter(n => n.task?.code === `DF-${task.id}` && n.type === "mention");

    await say(lead, "How is it going?");
    let rows = await about(dev);
    assert.deepEqual(rows.map(n => [n.text, n.quote, n.projectId]), [["left a comment", "How is it going?", projectId]]);
    assert.equal((await about(lead)).length, 0, "not about your own comment");

    await say(dev, "@Lena Lead almost done");
    rows = await about(lead);
    assert.deepEqual(rows.map(n => n.text), ["mentioned you in a comment"]);
  });

  it("stores read state and keeps each feed private", async () => {
    const before = await feed(dev);
    assert.ok(before.unread >= 2);
    const first = before.notifications[0].id;
    await dev.c.post("/api/notifications/read.php", { ids: [first] });
    assert.equal((await feed(dev)).unread, before.unread - 1);

    // Someone else marking ids does nothing to this feed.
    const others = (await feed(lead)).notifications.map(n => n.id);
    await dev.c.post("/api/notifications/read.php", { ids: others });
    assert.ok((await feed(lead)).unread > 0);

    await dev.c.post("/api/notifications/read.php", { all: true });
    assert.equal((await feed(dev)).unread, 0);
  });
});
