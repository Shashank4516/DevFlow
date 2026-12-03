/**
 * Demo-only MongoDB collections (no Postgres table behind them), showing shapes that suit a
 * document store: an event log, per-user inboxes, nested templates, daily rollups and flags.
 *
 * Every document has a fixed string _id and `demo: true`, so seeding is idempotent and
 * the demo data can be removed without touching anything else.
 */
import { getDb } from "./mongo.js";

export const DEMO_COLLECTIONS = [
  "activity_feed",
  "notifications",
  "project_templates",
  "analytics_daily",
  "feature_flags",
];
const PEOPLE = [
  { userId: 1, name: "Aarav Mehta", handle: "aarav" },
  { userId: 2, name: "Priya Sharma", handle: "priya" },
  { userId: 3, name: "Rohan Gupta", handle: "rohan" },
  { userId: 4, name: "Neha Verma", handle: "neha" },
  { userId: 5, name: "Kabir Singh", handle: "kabir" },
];
const PROJECTS = [
  { id: 101, name: "DevFlow Web", repo: "devflow-demo/web" },
  { id: 102, name: "Mobile App", repo: "devflow-demo/mobile" },
  { id: 103, name: "Payments Service", repo: "devflow-demo/payments" },
];
const TASKS = [
  "Set up CI pipeline",
  "Add dark mode toggle",
  "Fix login redirect loop",
  "Write onboarding docs",
  "Migrate avatars to CDN",
  "Add rate limiting to API",
  "Kanban drag-and-drop polish",
  "GitHub webhook retries",
];
/** Small deterministic PRNG so the demo data is the same on every seed. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
function pad(n, width = 3) {
  return String(n).padStart(width, "0");
}
/** Writes all demo collections. Returns the number of documents per collection. */
export async function seedDemo(now = new Date()) {
  const db = await getDb();
  const data = {
    activity_feed: activityFeed(now),
    notifications: notifications(now),
    project_templates: projectTemplates(now),
    analytics_daily: analyticsDaily(now),
    feature_flags: featureFlags(now),
  };
  const out = {};
  for (const name of DEMO_COLLECTIONS) {
    const docs = data[name];
    const ops = docs.map(d => ({
      replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true },
    }));
    const col = db.collection(name);
    await col.bulkWrite(ops, { ordered: false });
    // Drop demo docs left over from an older, larger seed.
    await col.deleteMany({ demo: true, _id: { $nin: docs.map(d => d._id) } });
    out[name] = docs.length;
  }
  await db.collection("activity_feed").createIndexes([
    { key: { projectId: 1, at: -1 }, name: "project_at" },
    { key: { "actor.userId": 1, at: -1 }, name: "actor_at" },
    { key: { type: 1 }, name: "type" },
  ]);
  await db.collection("notifications").createIndex({ userId: 1, read: 1, createdAt: -1 }, { name: "inbox" });
  await db.collection("analytics_daily").createIndex({ projectId: 1, date: -1 }, { name: "project_date" });
  await db.collection("project_templates").createIndex({ tags: 1 }, { name: "tags" });
  return out;
}
/** Removes every demo document (only those marked demo: true). */
export async function clearDemo() {
  const db = await getDb();
  const out = {};
  for (const name of DEMO_COLLECTIONS) {
    out[name] = (await db.collection(name).deleteMany({ demo: true })).deletedCount;
  }
  return out;
}
export async function demoCounts() {
  const db = await getDb();
  const out = {};
  for (const name of DEMO_COLLECTIONS) out[name] = await db.collection(name).countDocuments();
  return out;
}
export async function listDemo(name, limit = 50) {
  const db = await getDb();
  const sort =
    name === "activity_feed"
      ? { at: -1 }
      : name === "notifications"
        ? { createdAt: -1 }
        : name === "analytics_daily"
          ? { date: -1, projectId: 1 }
          : { _id: 1 };
  return db
    .collection(name)
    .find({})
    .sort(sort)
    .limit(Math.max(1, Math.min(limit, 200)))
    .toArray();
}
/** Example aggregation: events per type and the most active people over the feed. */
export async function demoInsights() {
  const db = await getDb();
  const [byType, topActors, byProject] = await Promise.all([
    db
      .collection("activity_feed")
      .aggregate([{ $group: { _id: "$type", count: { $sum: 1 } } }, { $sort: { count: -1 } }])
      .toArray(),
    db
      .collection("activity_feed")
      .aggregate([{ $group: { _id: "$actor.name", events: { $sum: 1 } } }, { $sort: { events: -1 } }, { $limit: 5 }])
      .toArray(),
    db
      .collection("analytics_daily")
      .aggregate([
        {
          $group: {
            _id: "$projectName",
            commits: { $sum: "$metrics.commits" },
            tasksCompleted: { $sum: "$metrics.tasksCompleted" },
            avgCycleHours: { $avg: "$metrics.avgCycleTimeHours" },
          },
        },
        { $project: { commits: 1, tasksCompleted: 1, avgCycleHours: { $round: ["$avgCycleHours", 1] } } },
        { $sort: { commits: -1 } },
      ])
      .toArray(),
  ]);
  return { byType, topActors, byProject };
}
// ---- generators -------------------------------------------------------
function activityFeed(now) {
  const r = rng(42);
  const types = ["task.created", "task.moved", "commit.pushed", "pr.opened", "pr.merged", "comment.added"];
  const columns = ["todo", "inprogress", "review", "complete"];
  const docs = [];
  for (let i = 1; i <= 60; i++) {
    const actor = PEOPLE[Math.floor(r() * PEOPLE.length)];
    const project = PROJECTS[Math.floor(r() * PROJECTS.length)];
    const type = types[Math.floor(r() * types.length)];
    const taskId = 1000 + Math.floor(r() * 40);
    const task = TASKS[taskId % TASKS.length];
    const at = new Date(now.getTime() - i * (45 + Math.floor(r() * 90)) * 60_000);
    let payload;
    switch (type) {
      case "task.created":
        payload = { taskId, title: task, column: "todo" };
        break;
      case "task.moved": {
        const from = Math.floor(r() * 3);
        payload = { taskId, title: task, from: columns[from], to: columns[from + 1] };
        break;
      }
      case "commit.pushed":
        payload = {
          repo: project.repo,
          branch: `feature/DF-${taskId}`,
          sha: Math.floor(r() * 0xfffffff)
            .toString(16)
            .padStart(7, "0"),
          message: `DF-${taskId}: ${task.toLowerCase()}`,
          stats: { additions: Math.floor(r() * 300), deletions: Math.floor(r() * 120), files: 1 + Math.floor(r() * 9) },
        };
        break;
      case "pr.opened":
      case "pr.merged":
        payload = {
          repo: project.repo,
          number: 10 + Math.floor(r() * 90),
          title: `DF-${taskId} ${task}`,
          reviewers: PEOPLE.filter(p => p.userId !== actor.userId)
            .slice(0, 1 + Math.floor(r() * 2))
            .map(p => p.handle),
        };
        break;
      default:
        payload = { taskId, title: task, text: "Looks good, left a couple of small notes." };
    }
    docs.push({
      _id: `demo-activity-${pad(i)}`,
      type,
      at,
      actor,
      projectId: project.id,
      projectName: project.name,
      payload,
      demo: true,
    });
  }
  return docs;
}
function notifications(now) {
  const r = rng(7);
  const kinds = [
    { kind: "mention", text: (a, t) => `${a} mentioned you on "${t}"` },
    { kind: "assigned", text: (a, t) => `${a} assigned you "${t}"` },
    { kind: "review_requested", text: (a, t) => `${a} requested your review on "${t}"` },
    { kind: "friend_request", text: a => `${a} sent you a friend request` },
    { kind: "build_failed", text: (_a, t) => `CI failed on "${t}"` },
  ];
  const docs = [];
  let n = 0;
  for (const user of PEOPLE) {
    for (let j = 0; j < 6; j++) {
      n++;
      const k = kinds[Math.floor(r() * kinds.length)];
      const actor = PEOPLE.filter(p => p.userId !== user.userId)[Math.floor(r() * (PEOPLE.length - 1))];
      const task = TASKS[Math.floor(r() * TASKS.length)];
      const project = PROJECTS[Math.floor(r() * PROJECTS.length)];
      docs.push({
        _id: `demo-notif-${pad(n)}`,
        userId: user.userId,
        kind: k.kind,
        text: k.text(actor.name, task),
        actor: { userId: actor.userId, name: actor.name },
        link: { projectId: project.id, projectName: project.name },
        read: r() < 0.45,
        createdAt: new Date(now.getTime() - (n * 37 + Math.floor(r() * 60)) * 60_000),
        demo: true,
      });
    }
  }
  return docs;
}
function projectTemplates(now) {
  const t = (title, todos, badges = []) => ({
    title,
    badges,
    todos: todos.map((text, i) => ({ text, sortOrder: i })),
  });
  return [
    {
      _id: "demo-template-scrum",
      name: "Scrum sprint",
      description: "Two-week sprint board with a review column.",
      tags: ["agile", "scrum", "team"],
      columns: [
        { key: "todo", title: "Backlog", wipLimit: null },
        { key: "inprogress", title: "In progress", wipLimit: 4 },
        { key: "review", title: "Review", wipLimit: 3 },
        { key: "complete", title: "Done", wipLimit: null },
      ],
      starterTasks: [
        t("Sprint planning", ["Pick sprint goal", "Estimate stories", "Assign owners"], ["meeting"]),
        t("Daily stand-up notes", ["Yesterday", "Today", "Blockers"]),
        t("Sprint retro", ["What went well", "What to improve", "Action items"], ["meeting"]),
      ],
      usageCount: 128,
      createdAt: now,
      demo: true,
    },
    {
      _id: "demo-template-bugbash",
      name: "Bug bash",
      description: "Triage and fix a batch of bugs before a release.",
      tags: ["qa", "release"],
      columns: [
        { key: "todo", title: "Reported", wipLimit: null },
        { key: "inprogress", title: "Fixing", wipLimit: 5 },
        { key: "review", title: "Verify", wipLimit: null },
        { key: "complete", title: "Closed", wipLimit: null },
      ],
      starterTasks: [
        t("Triage incoming reports", ["Reproduce", "Label severity", "Assign"], ["triage"]),
        t("Regression test pass", ["Auth flows", "Payments", "Chat"], ["qa"]),
      ],
      usageCount: 54,
      createdAt: now,
      demo: true,
    },
    {
      _id: "demo-template-launch",
      name: "Product launch",
      description: "Everything from final QA to the launch announcement.",
      tags: ["marketing", "release", "cross-team"],
      columns: [
        { key: "todo", title: "To do", wipLimit: null },
        { key: "inprogress", title: "Doing", wipLimit: null },
        { key: "complete", title: "Done", wipLimit: null },
      ],
      starterTasks: [
        t("Launch checklist", ["Final QA sign-off", "Status page ready", "Rollback plan"], ["release"]),
        t("Announcement", ["Blog post", "Changelog", "Social posts"], ["marketing"]),
        t("Post-launch monitoring", ["Error rates", "Signup funnel", "Support inbox"]),
      ],
      usageCount: 31,
      createdAt: now,
      demo: true,
    },
    {
      _id: "demo-template-oss",
      name: "Open-source maintenance",
      description: "Issues, PR reviews and releases for a public repo.",
      tags: ["github", "oss"],
      columns: [
        { key: "todo", title: "Issues", wipLimit: null },
        { key: "review", title: "PRs to review", wipLimit: 10 },
        { key: "complete", title: "Released", wipLimit: null },
      ],
      starterTasks: [
        t("Weekly issue triage", ["Close duplicates", "Label good-first-issue", "Reply to new issues"], ["github"]),
        t("Cut a release", ["Update changelog", "Tag version", "Publish package"], ["release"]),
      ],
      usageCount: 76,
      createdAt: now,
      demo: true,
    },
  ];
}
function analyticsDaily(now) {
  const r = rng(2026);
  const docs = [];
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let d = 0; d < 30; d++) {
    const date = new Date(today.getTime() - d * 86_400_000);
    const weekend = [0, 6].includes(date.getUTCDay());
    for (const p of PROJECTS) {
      const scale = weekend ? 0.25 : 1;
      const commits = Math.round((4 + r() * 18) * scale);
      docs.push({
        _id: `demo-analytics-${p.id}-${date.toISOString().slice(0, 10)}`,
        projectId: p.id,
        projectName: p.name,
        date,
        metrics: {
          commits,
          prsOpened: Math.round(r() * 4 * scale),
          prsMerged: Math.round(r() * 3 * scale),
          tasksCreated: Math.round((1 + r() * 6) * scale),
          tasksCompleted: Math.round(r() * 5 * scale),
          avgCycleTimeHours: Math.round((8 + r() * 40) * 10) / 10,
          activeMembers: Math.max(1, Math.round((2 + r() * 3) * scale)),
        },
        ci: { runs: commits, failed: Math.round(commits * r() * 0.2) },
        demo: true,
      });
    }
  }
  return docs;
}
function featureFlags(now) {
  return [
    {
      _id: "demo-flag-ai-summaries",
      key: "ai_task_summaries",
      description: "Show an AI summary on each task card.",
      enabled: true,
      rollout: { percentage: 25, allowUserIds: [1, 2] },
      updatedAt: now,
      demo: true,
    },
    {
      _id: "demo-flag-new-kanban",
      key: "kanban_v2",
      description: "New drag-and-drop board with swimlanes.",
      enabled: true,
      rollout: { percentage: 100, allowUserIds: [] },
      updatedAt: now,
      demo: true,
    },
    {
      _id: "demo-flag-voice-rooms",
      key: "voice_rooms",
      description: "Always-on voice rooms per channel (WebRTC).",
      enabled: false,
      rollout: { percentage: 0, allowUserIds: [3] },
      updatedAt: now,
      demo: true,
    },
    {
      _id: "demo-flag-gh-auto-move",
      key: "github_auto_move_tasks",
      description: "Move tasks on push / PR events from the GitHub webhook.",
      enabled: true,
      rollout: { percentage: 100, allowUserIds: [] },
      variants: { onPush: "inprogress", onPrOpen: "review", onMerge: "complete" },
      updatedAt: now,
      demo: true,
    },
  ];
}
