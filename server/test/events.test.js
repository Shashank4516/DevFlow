import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { ORIGIN, befriend, pool, resetDatabase, signUp, startServer } from "./helpers.js";
import { endStreams, openStreamCount, startEventSync, stopEventSync } from "../src/lib/events.js";
import { scheduleOfflineCheck } from "../src/lib/presence.js";

let server;
let base;

before(async () => {
  await resetDatabase();
  ({ server, base } = await startServer());
});

after(async () => {
  await stopEventSync();
  await new Promise(resolve => server.close(resolve));
  await pool.end();
});

/** Opens a user's live stream and collects its events. */
const openStream = async user => {
  const controller = new AbortController();
  const res = await fetch(`${base}/api/events/stream`, {
    headers: { Origin: ORIGIN, Cookie: user.c.cookie },
    signal: controller.signal,
  });
  const events = [];
  const waiters = [];
  (async () => {
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let end;
        while ((end = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          const data = block.split("\n").find(line => line.startsWith("data: "));
          if (!data) continue;
          events.push(JSON.parse(data.slice(6)));
          waiters.splice(0).forEach(fn => fn());
        }
      }
    } catch {
      // Aborted.
    }
  })();
  /** Resolves with the first event matching `test`, or rejects after a timeout. */
  const next = (test, ms = 2000) =>
    new Promise((resolve, reject) => {
      const check = () => {
        const found = events.find(test);
        if (found) {
          clearTimeout(timer);
          resolve(found);
          return true;
        }
        return false;
      };
      const timer = setTimeout(() => reject(new Error(`no matching event; got ${JSON.stringify(events)}`)), ms);
      if (!check()) waiters.push(function retry() { if (!check()) waiters.push(retry); });
    });
  await next(e => e.type === "ready");
  return { res, events, next, close: () => controller.abort() };
};

describe("live events", () => {
  let alice;
  let bob;

  before(async () => {
    alice = await signUp(base, "Alice Live", "alice-live@example.com");
    bob = await signUp(base, "Bob Live", "bob-live@example.com");
    await befriend(alice, bob);
  });

  it("needs a session", async () => {
    const res = await fetch(`${base}/api/events/stream`, { headers: { Origin: ORIGIN } });
    assert.equal(res.status, 401);
  });

  it("streams as text/event-stream", async () => {
    const stream = await openStream(bob);
    assert.match(stream.res.headers.get("content-type"), /^text\/event-stream/);
    stream.close();
  });

  it("tells a member straight away when a friend adds them to a channel", async () => {
    const stream = await openStream(bob);
    await alice.c.post("/api/channels/create.php", { name: "live-team", members: [bob.id] });
    const changed = await stream.next(e => e.type === "channels_changed");
    assert.ok(changed.channelId);
    await stream.next(e => e.type === "notification" && e.kind === "channel_added");
    stream.close();
  });

  it("does not send other people's events", async () => {
    const carol = await signUp(base, "Carol Live", "carol-live@example.com");
    const stream = await openStream(carol);
    await alice.c.post("/api/channels/create.php", { name: "not-for-carol", members: [bob.id] });
    await assert.rejects(stream.next(e => e.type === "channels_changed", 300));
    stream.close();
  });

  it("delivers through Postgres NOTIFY when the listener is running", async () => {
    await startEventSync();
    const stream = await openStream(bob);
    await alice.c.post("/api/channels/create.php", { name: "via-notify", members: [bob.id] });
    await stream.next(e => e.type === "channels_changed");
    stream.close();
    await stopEventSync();
  });

  it("ends open streams on shutdown", async () => {
    const stream = await openStream(bob);
    assert.ok(openStreamCount() > 0);
    endStreams();
    assert.equal(openStreamCount(), 0);
    stream.close();
  });
});

describe("live presence", () => {
  let ann;
  let ben;
  let stranger;

  const setAway = user => pool.query("UPDATE users SET last_seen_at = now() - interval '10 minutes' WHERE id = $1", [user.id]);
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  before(async () => {
    ann = await signUp(base, "Ann Presence", "ann-presence@example.com");
    ben = await signUp(base, "Ben Presence", "ben-presence@example.com");
    stranger = await signUp(base, "Stan Presence", "stan-presence@example.com");
    await befriend(ann, ben);
  });

  it("tells friends straight away when someone comes online", async () => {
    const benStream = await openStream(ben);
    await setAway(ann);
    await ann.c.post("/api/presence/ping.php");
    const event = await benStream.next(e => e.type === "presence" && e.userId === ann.id);
    assert.equal(event.status, "Active");
    benStream.close();
  });

  it("counts opening the app as coming online", async () => {
    const benStream = await openStream(ben);
    await setAway(ann);
    const annStream = await openStream(ann);
    await benStream.next(e => e.type === "presence" && e.userId === ann.id && e.status === "Active");
    annStream.close();
    benStream.close();
  });

  it("does not repeat the event for every ping while online", async () => {
    await ann.c.post("/api/presence/ping.php");
    const benStream = await openStream(ben);
    await ann.c.post("/api/presence/ping.php");
    await assert.rejects(benStream.next(e => e.type === "presence" && e.userId === ann.id, 300));
    benStream.close();
  });

  it("does not tell people who are not friends", async () => {
    const strangerStream = await openStream(stranger);
    await setAway(ann);
    await ann.c.post("/api/presence/ping.php");
    await assert.rejects(strangerStream.next(e => e.type === "presence", 300));
    strangerStream.close();
  });

  it("tells friends when someone has gone away", async () => {
    const benStream = await openStream(ben);
    await setAway(ann);
    scheduleOfflineCheck(ann.id, 10);
    const event = await benStream.next(e => e.type === "presence" && e.userId === ann.id);
    assert.equal(event.status, "Away");
    benStream.close();
  });

  it("does not report someone as away while another tab is still pinging", async () => {
    const benStream = await openStream(ben);
    scheduleOfflineCheck(ann.id, 200); // One tab closes...
    await wait(20);
    await ann.c.post("/api/presence/ping.php"); // ...another tab pings within the grace period.
    await wait(400);
    assert.equal(benStream.events.some(e => e.type === "presence" && e.status === "Away"), false);
    benStream.close();
  });

  const annStatusFor = async user => {
    const list = await user.c.get("/api/friends/accepted.php");
    return list.data.find(f => Number(f.id) === ann.id)?.status;
  };

  it("shows someone as away in the friends list as soon as they leave", async () => {
    await ann.c.post("/api/presence/ping.php");
    assert.equal(await annStatusFor(ben), "Active");
    const benStream = await openStream(ben);
    // Ann pinged a moment ago (inside the online window), then her last tab closed.
    scheduleOfflineCheck(ann.id, 10);
    await benStream.next(e => e.type === "presence" && e.userId === ann.id && e.status === "Away");
    assert.equal(await annStatusFor(ben), "Away");
    benStream.close();
  });

  it("shows them online again on their next ping", async () => {
    const benStream = await openStream(ben);
    await ann.c.post("/api/presence/ping.php");
    await benStream.next(e => e.type === "presence" && e.userId === ann.id && e.status === "Active");
    assert.equal(await annStatusFor(ben), "Active");
    benStream.close();
  });

  const pick = value => ann.c.post("/update-user-settings.php", { field: "status", value });

  it("shows friends the status someone picks, straight away and in every list", async () => {
    await ann.c.post("/api/presence/ping.php");
    await ann.c.post("/api/channels/create.php", { name: "status-team", members: [ben.id] });
    const benStream = await openStream(ben);
    await pick("Do not disturb");
    await benStream.next(e => e.type === "presence" && e.userId === ann.id && e.status === "Do not disturb");
    assert.equal(await annStatusFor(ben), "Do not disturb");
    assert.equal((await ben.c.get(`/get-user-details/${ann.id}`)).data.status, "Do not disturb");
    const { id } = (await ben.c.get("/api/channels/list.php")).data.find(c => c.name === "status-team");
    const details = (await ben.c.get(`/api/channels/details.php?id=${id}`)).data;
    assert.equal(details.members.find(m => Number(m.id) === ann.id).status, "Do not disturb");
    benStream.close();
  });

  it("shows someone who left as away, and their picked status again when they return", async () => {
    const benStream = await openStream(ben);
    await setAway(ann);
    assert.equal(await annStatusFor(ben), "Away");
    await ann.c.post("/api/presence/ping.php");
    await benStream.next(e => e.type === "presence" && e.userId === ann.id && e.status === "Do not disturb");
    benStream.close();
  });

  it("ignores a status it does not know, and goes back to active", async () => {
    await pick("Hacked");
    assert.equal(await annStatusFor(ben), "Active");
    await pick("Active");
    assert.equal(await annStatusFor(ben), "Active");
  });
});

describe("typing indicators", () => {
  let tia;
  let tom;
  let tess;
  let outsider;
  let channelId;

  before(async () => {
    tia = await signUp(base, "Tia Typing", "tia-typing@example.com");
    tom = await signUp(base, "Tom Typing", "tom-typing@example.com");
    tess = await signUp(base, "Tess Typing", "tess-typing@example.com");
    outsider = await signUp(base, "Otto Typing", "otto-typing@example.com");
    await befriend(tia, tom);
    await befriend(tia, tess);
    await tia.c.post("/api/channels/create.php", { name: "typing-room", members: [tom.id, tess.id] });
    const list = await tom.c.get("/api/channels/list.php");
    channelId = list.data.find(c => c.name === "typing-room").id;
  });

  it("tells a friend you are typing to them, and when you stop", async () => {
    const tomStream = await openStream(tom);
    const res = await tia.c.post("/api/typing.php", { to_user_id: tom.id });
    assert.equal(res.status, 200);
    const started = await tomStream.next(e => e.type === "typing" && e.typing);
    assert.equal(started.chat, "dm");
    assert.equal(started.chatId, String(tia.id)); // Tom's chat with Tia
    assert.equal(started.user.firstName, "Tia");
    await tia.c.post("/api/typing.php", { to_user_id: tom.id, typing: false });
    await tomStream.next(e => e.type === "typing" && e.typing === false);
    tomStream.close();
  });

  it("refuses typing to someone who is not a friend", async () => {
    const res = await outsider.c.post("/api/typing.php", { to_user_id: tom.id });
    assert.equal(res.status, 403);
  });

  it("tells the other channel members, not the typer", async () => {
    const tomStream = await openStream(tom);
    const tessStream = await openStream(tess);
    const tiaStream = await openStream(tia);
    await tia.c.post("/api/typing.php", { channel_id: channelId });
    for (const s of [tomStream, tessStream]) {
      const e = await s.next(ev => ev.type === "typing" && ev.chat === "channel");
      assert.equal(e.chatId, String(channelId));
    }
    await assert.rejects(tiaStream.next(e => e.type === "typing", 300));
    [tomStream, tessStream, tiaStream].forEach(s => s.close());
  });

  it("refuses typing in a channel you are not in", async () => {
    const res = await outsider.c.post("/api/typing.php", { channel_id: channelId });
    assert.equal(res.status, 403);
  });

  it("needs a chat to type in", async () => {
    const res = await tia.c.post("/api/typing.php", {});
    assert.equal(res.status, 400);
  });
});

describe("live Kanban boards", () => {
  let owner;
  let mate;
  let outsider;
  let projectId;
  let taskId;

  before(async () => {
    owner = await signUp(base, "Olive Board", "olive-board@example.com");
    mate = await signUp(base, "Milo Board", "milo-board@example.com");
    outsider = await signUp(base, "Otto Board", "otto-board@example.com");
    await befriend(owner, mate);
    const created = await owner.c.post("/api/projects/create.php", { name: "Live board" });
    projectId = created.data.project.id;
    await owner.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: mate.id });
    const task = await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Ship it" });
    taskId = Number(task.data.task.id);
  });

  const isBoard = (kind = "tasks") => e => e.type === "board_changed" && e.projectId === projectId && e.kind === kind;

  it("tells other members straight away when a task moves", async () => {
    const stream = await openStream(mate);
    await owner.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: taskId, column_key: "inprogress" });
    const event = await stream.next(isBoard());
    assert.equal(event.taskId, taskId);
    assert.equal(event.actorId, owner.id);
    stream.close();
  });

  it("tells members about new tasks and checklist changes", async () => {
    const stream = await openStream(mate);
    await owner.c.post("/api/projects/task_create.php", { project_id: projectId, title: "Second" });
    await stream.next(isBoard());
    stream.events.length = 0;
    await owner.c.post("/api/projects/task_todos_create.php", { project_id: projectId, task_id: taskId, text: "Step" });
    const event = await stream.next(isBoard());
    assert.equal(event.taskId, taskId);
    stream.close();
  });

  it("tells a new member that they were added", async () => {
    const newbie = await signUp(base, "Nia Board", "nia-board@example.com");
    await befriend(owner, newbie);
    const stream = await openStream(newbie);
    await owner.c.post("/api/projects/invite.php", { project_id: projectId, friend_user_id: newbie.id });
    await stream.next(isBoard("members"));
    stream.close();
  });

  it("does not tell people outside the project", async () => {
    const stream = await openStream(outsider);
    await owner.c.post("/api/projects/task_move.php", { project_id: projectId, task_id: taskId, column_key: "todo" });
    await assert.rejects(stream.next(e => e.type === "board_changed", 300));
    stream.close();
  });
});
