/**
 * Copies a few Postgres tables into MongoDB as documents (read-only on Postgres).
 *
 *   projects + project_members + project_repos + project_tasks + project_task_todos
 *     -> one `projects` document per project with members, repos and tasks embedded,
 *        and each task's todos embedded in the task. Five tables, one collection.
 *   user_bookmarks -> `user_bookmarks` (1:1 copy)
 *
 * Re-runnable: documents are keyed by the Postgres id and replaced on each run, and
 * documents whose row is gone are removed. Users (tokens, password hashes) and messages
 * are deliberately left out.
 */
import { query } from "../db.js";
import { getDb } from "./mongo.js";

const BATCH = 200;
let running = null;

const replaceAll = async (col, docs) => {
  if (!docs.length) return;
  await col.bulkWrite(
    docs.map(doc => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })),
    { ordered: false },
  );
};

const groupBy = (rows, key) => {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row[key])) map.set(row[key], []);
    map.get(row[key]).push(row);
  }
  return map;
};

const syncProjects = async (db, syncedAt) => {
  const col = db.collection("projects");
  const seen = [];
  let cursor = 0;
  for (;;) {
    const projects = await query(
      `SELECT id, owner_id, name, created_at FROM projects WHERE id > $1 ORDER BY id LIMIT $2`,
      [cursor, BATCH],
    );
    if (!projects.length) break;
    cursor = projects.at(-1).id;
    const ids = projects.map(p => p.id);

    const [members, repos, tasks] = await Promise.all([
      query(
        `SELECT project_id, user_id, role, joined_at FROM project_members WHERE project_id = ANY($1) ORDER BY joined_at`,
        [ids],
      ),
      query(
        `SELECT id, project_id, repo_full_name, default_branch, sort_order, created_at
           FROM project_repos WHERE project_id = ANY($1) ORDER BY sort_order, id`,
        [ids],
      ),
      query(
        `SELECT id, project_id, title, description, column_key, sort_order, files_count, comments_count,
                badges, assignee_user_id, created_at, updated_at
           FROM project_tasks WHERE project_id = ANY($1) ORDER BY column_key, sort_order, id`,
        [ids],
      ),
    ]);
    const todos = tasks.length
      ? await query(
          `SELECT id, task_id, text, is_done, sort_order, created_at
             FROM project_task_todos WHERE task_id = ANY($1) ORDER BY sort_order, id`,
          [tasks.map(t => t.id)],
        )
      : [];

    const membersBy = groupBy(members, "project_id");
    const reposBy = groupBy(repos, "project_id");
    const tasksBy = groupBy(tasks, "project_id");
    const todosBy = groupBy(todos, "task_id");

    const docs = projects.map(p => {
      const pTasks = tasksBy.get(p.id) || [];
      const tasksByColumn = {};
      for (const t of pTasks) tasksByColumn[t.column_key] = (tasksByColumn[t.column_key] || 0) + 1;
      const pMembers = membersBy.get(p.id) || [];
      const pRepos = reposBy.get(p.id) || [];
      seen.push(p.id);
      return {
        _id: p.id,
        name: p.name,
        ownerId: p.owner_id,
        createdAt: p.created_at,
        members: pMembers.map(m => ({ userId: m.user_id, role: m.role, joinedAt: m.joined_at })),
        repos: pRepos.map(r => ({
          id: r.id,
          repoFullName: r.repo_full_name,
          defaultBranch: r.default_branch,
          sortOrder: r.sort_order,
          createdAt: r.created_at,
        })),
        tasks: pTasks.map(t => {
          const tTodos = todosBy.get(t.id) || [];
          return {
            id: t.id,
            title: t.title,
            description: t.description,
            column: t.column_key,
            sortOrder: t.sort_order,
            progress: { done: tTodos.filter(x => x.is_done).length, total: tTodos.length },
            counts: { files: t.files_count, comments: t.comments_count },
            badges: t.badges,
            assigneeUserId: t.assignee_user_id,
            createdAt: t.created_at,
            updatedAt: t.updated_at,
            todos: tTodos.map(x => ({
              id: x.id,
              text: x.text,
              isDone: x.is_done,
              sortOrder: x.sort_order,
              createdAt: x.created_at,
            })),
          };
        }),
        stats: {
          memberCount: pMembers.length,
          repoCount: pRepos.length,
          taskCount: pTasks.length,
          tasksByColumn,
        },
        source: { table: "projects", id: p.id },
        syncedAt,
      };
    });
    await replaceAll(col, docs);
  }
  const removed = (await col.deleteMany({ _id: { $nin: seen } })).deletedCount;
  return { upserted: seen.length, removed };
};

const syncBookmarks = async (db, syncedAt) => {
  const col = db.collection("user_bookmarks");
  const seen = [];
  let cursor = 0;
  for (;;) {
    const rows = await query(
      `SELECT id, user_id, icon, title, "desc", created_at, updated_at
         FROM user_bookmarks WHERE id > $1 ORDER BY id LIMIT $2`,
      [cursor, BATCH * 5],
    );
    if (!rows.length) break;
    cursor = rows.at(-1).id;
    await replaceAll(
      col,
      rows.map(b => {
        seen.push(b.id);
        return {
          _id: b.id,
          userId: b.user_id,
          icon: b.icon,
          title: b.title,
          desc: b.desc,
          createdAt: b.created_at,
          updatedAt: b.updated_at,
          source: { table: "user_bookmarks", id: b.id },
          syncedAt,
        };
      }),
    );
  }
  const removed = (await col.deleteMany({ _id: { $nin: seen } })).deletedCount;
  return { upserted: seen.length, removed };
};

const ensureIndexes = async db => {
  await db.collection("projects").createIndexes([
    { key: { "members.userId": 1 }, name: "members_user" },
    { key: { ownerId: 1 }, name: "owner" },
    { key: { "tasks.id": 1 }, name: "task_id" },
  ]);
  await db.collection("user_bookmarks").createIndex({ userId: 1, createdAt: -1 }, { name: "user_created" });
  await db.collection("sync_runs").createIndex({ finished_at: -1 }, { name: "finished" });
};

const doSync = async () => {
  const started = new Date();
  const result = { ok: false, started_at: started, finished_at: null, duration_ms: 0, collections: {} };
  let db = null;
  try {
    db = await getDb();
    result.db = db.databaseName;
    await ensureIndexes(db);
    result.collections.projects = await syncProjects(db, started);
    result.collections.user_bookmarks = await syncBookmarks(db, started);
    result.ok = true;
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
  }
  result.finished_at = new Date();
  result.duration_ms = result.finished_at - started;
  if (db)
    await db
      .collection("sync_runs")
      .insertOne({ ...result })
      .catch(() => {});
  return result;
};

/** Runs one sync; concurrent callers share the same run. Never throws. */
export const syncToMongo = () => {
  running ??= doSync().finally(() => {
    running = null;
  });
  return running;
};

/** Row counts in Postgres next to document counts in MongoDB, plus the last run. */
export const syncStatus = async () => {
  const [counts] = await query(`SELECT
      (SELECT count(*) FROM projects)::int           AS projects,
      (SELECT count(*) FROM project_members)::int    AS project_members,
      (SELECT count(*) FROM project_repos)::int      AS project_repos,
      (SELECT count(*) FROM project_tasks)::int      AS project_tasks,
      (SELECT count(*) FROM project_task_todos)::int AS project_task_todos,
      (SELECT count(*) FROM user_bookmarks)::int     AS user_bookmarks`);
  const db = await getDb();
  return {
    db: db.databaseName,
    postgres: counts,
    mongo: {
      projects: await db.collection("projects").countDocuments(),
      user_bookmarks: await db.collection("user_bookmarks").countDocuments(),
    },
    last_run: await db
      .collection("sync_runs")
      .find({}, { projection: { _id: 0 } })
      .sort({ finished_at: -1 })
      .limit(1)
      .next(),
  };
};

export const mongoProjectsFor = async userId =>
  (await getDb()).collection("projects").find({ "members.userId": userId }).sort({ _id: 1 }).limit(50).toArray();

export const mongoBookmarksFor = async userId =>
  (await getDb()).collection("user_bookmarks").find({ userId }).sort({ createdAt: -1 }).limit(100).toArray();

/** Aggregation over the embedded tasks and todos of the user's projects. */
export const mongoTaskSummary = async userId =>
  (await getDb())
    .collection("projects")
    .aggregate([
      { $match: { "members.userId": userId } },
      { $unwind: "$tasks" },
      {
        $group: {
          _id: "$tasks.column",
          tasks: { $sum: 1 },
          todos: { $sum: { $size: "$tasks.todos" } },
          todosDone: { $sum: { $size: { $filter: { input: "$tasks.todos", cond: "$$this.isDone" } } } },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();
