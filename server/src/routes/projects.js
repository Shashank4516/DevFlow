/** Stack: projects, Kanban tasks, checklists, members and linked repos. Ported from backend/api/projects. */
import { Router } from "express";
import { one, query, tx } from "../db.js";
import { HttpError, badRequest, forbidden, idParam, notFound, text } from "../lib/http.js";
import { fileUrl } from "../lib/files.js";
import { buildWorkgraph, githubToken, readRepo } from "../lib/github.js";
import { areFriends } from "../lib/social.js";
import { fullName, initials } from "../lib/users.js";
import { notify, taskRef } from "../lib/notifications.js";
import { publishBoardChange } from "../lib/projectEvents.js";
import { recordTaskEvent } from "../lib/taskEvents.js";

const router = Router();

const COLUMNS = ["todo", "inprogress", "review", "complete"];

/* ─── Access ───────────────────────────────────────────────── */

/** Loads the project and the caller's role, or answers 404 / 403. */
const loadProject = async (projectId, userId) => {
  const row = await one(
    `SELECT p.id, p.name, p.owner_id, pm.role
       FROM projects p LEFT JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $2
      WHERE p.id = $1`,
    [projectId, userId],
  );
  if (!row) throw notFound("project_not_found");
  if (!row.role && row.owner_id !== userId) throw forbidden();
  return { ...row, canManage: row.owner_id === userId || row.role === "owner" };
};

const projectFrom = req => loadProject(idParam(req.body?.project_id ?? req.query.project_id, "project_id"), req.userId);

const isMember = async (projectId, userId) =>
  !!(await one("SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2", [projectId, userId]));

/** `null` clears the assignee; otherwise the user must be a project member. */
const readAssignee = async (value, projectId) => {
  if (value === null || value === "" || value === 0 || value === "0") return null;
  const id = idParam(value, "assignee_user_id");
  if (!(await isMember(projectId, id))) throw badRequest("invalid_assignee");
  return id;
};

const MAX_LABELS = 10;

/** Label names, trimmed, without repeats ("bug" and "Bug" are the same). */
const readLabels = value => {
  if (!Array.isArray(value)) throw badRequest("invalid_badges");
  const labels = new Map();
  for (const item of value) {
    const label = text(item, "badge", { max: 30, required: true });
    if (!labels.has(label.toLowerCase())) labels.set(label.toLowerCase(), label);
  }
  if (labels.size > MAX_LABELS) throw badRequest("too_many_badges");
  return JSON.stringify([...labels.values()]);
};

/* ─── Shapes ───────────────────────────────────────────────── */

const TASK_SELECT = `
  t.id, t.title, t.description, t.column_key, t.files_count, t.badges, t.assignee_user_id,
  au.first_name AS a_first, au.last_name AS a_last, au.profile_image AS a_image,
  (SELECT count(*)::int FROM project_task_todos td WHERE td.task_id = t.id) AS todo_total,
  (SELECT count(*)::int FROM project_task_todos td WHERE td.task_id = t.id AND td.is_done) AS todo_done,
  (SELECT count(*)::int FROM project_task_comments tc WHERE tc.task_id = t.id) AS comments_count`;

const TASK_FROM = "project_tasks t LEFT JOIN users au ON au.id = t.assignee_user_id";

const toPerson = (id, first, last, image) => {
  const u = { first_name: first || "", last_name: last || "" };
  return {
    user_id: id,
    name: fullName(u),
    firstName: u.first_name,
    lastName: u.last_name,
    profileImage: fileUrl(image) || "",
    initials: initials(u),
  };
};

const toTask = r => ({
  id: String(r.id),
  title: r.title,
  description: r.description || "",
  column_key: r.column_key,
  progress: { done: r.todo_done, total: r.todo_total },
  files: r.files_count,
  comments: r.comments_count,
  badges: (Array.isArray(r.badges) ? r.badges : []).map(b => ({ label: typeof b === "string" ? b : String(b?.label || "") })),
  assignee: r.assignee_user_id ? toPerson(r.assignee_user_id, r.a_first, r.a_last, r.a_image) : null,
});

const loadTask = async (taskId, projectId) => {
  const row = await one(`SELECT ${TASK_SELECT} FROM ${TASK_FROM} WHERE t.id = $1 AND t.project_id = $2`, [taskId, projectId]);
  if (!row) throw notFound("task_not_found");
  return row;
};

const toProject = p => ({ id: p.id, name: p.name, owner_id: p.owner_id });

const notifyAssignee = (task, projectId, actorId) =>
  task.assignee_user_id &&
  notify({
    userIds: [task.assignee_user_id],
    actorId,
    type: "task_assigned",
    text: "assigned you a task",
    data: { task: taskRef(task), projectId },
  });

const progressOf = async taskId =>
  one(
    `SELECT count(*) FILTER (WHERE is_done)::int AS done, count(*)::int AS total
       FROM project_task_todos WHERE task_id = $1`,
    [taskId],
  );

/* ─── Projects ─────────────────────────────────────────────── */

router.get("/api/projects/list.php", async (req, res) => {
  const rows = await query(
    `SELECT p.id, p.name, p.owner_id FROM projects p
       JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $1
      ORDER BY p.created_at, p.id`,
    [req.userId],
  );
  res.json({ projects: rows.map(toProject) });
});

router.post("/api/projects/create.php", async (req, res) => {
  const name = text(req.body?.name, "name", { max: 200, required: true });
  const project = await tx(async client => {
    const row = (
      await client.query("INSERT INTO projects (owner_id, name) VALUES ($1, $2) RETURNING id, name, owner_id", [req.userId, name])
    ).rows[0];
    await client.query("INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')", [row.id, req.userId]);
    return row;
  });
  res.json({ project: toProject(project) });
});

router.get("/api/projects/board.php", async (req, res) => {
  const project = await projectFrom(req);
  const rows = await query(
    `SELECT ${TASK_SELECT} FROM ${TASK_FROM} WHERE t.project_id = $1
      ORDER BY array_position($2::text[], t.column_key), t.sort_order, t.id`,
    [project.id, COLUMNS],
  );
  res.json({ project: toProject(project), tasks: rows.map(toTask) });
});

router.get("/api/projects/category_counts.php", async (req, res) => {
  const project = await projectFrom(req);
  const rows = await query("SELECT column_key, count(*)::int AS n FROM project_tasks WHERE project_id = $1 GROUP BY column_key", [
    project.id,
  ]);
  const counts = Object.fromEntries(COLUMNS.map(c => [c, 0]));
  rows.forEach(r => {
    counts[r.column_key] = r.n;
  });
  res.json({ counts });
});

router.get("/api/projects/members.php", async (req, res) => {
  const project = await projectFrom(req);
  const rows = await query(
    `SELECT pm.user_id, pm.role, u.first_name, u.last_name, u.profile_image
       FROM project_members pm JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = $1
      ORDER BY (pm.role = 'owner') DESC, pm.joined_at, u.first_name`,
    [project.id],
  );
  res.json({
    members: rows.map(r => ({ ...toPerson(r.user_id, r.first_name, r.last_name, r.profile_image), role: r.role })),
  });
});

router.post("/api/projects/invite.php", async (req, res) => {
  const project = await projectFrom(req);
  const friendId = idParam(req.body?.friend_user_id, "friend_user_id");
  if (friendId === req.userId) throw badRequest("cannot_invite_self");
  if (!(await areFriends(req.userId, friendId))) throw badRequest("not_friends");
  const added = await one(
    "INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'member') ON CONFLICT DO NOTHING RETURNING 1",
    [project.id, friendId],
  );
  if (!added) throw new HttpError(409, "already_member");
  await notify({
    userIds: [friendId],
    actorId: req.userId,
    type: "project_added",
    text: `added you to the project ${project.name}`,
    data: { projectId: project.id },
  });
  res.json({ ok: true });
  void publishBoardChange(project.id, { kind: "members", actorId: req.userId });
});

router.get("/api/projects/suggest_assignee.php", async (req, res) => {
  const project = await projectFrom(req);
  const rows = await query(
    `SELECT pm.user_id,
            (SELECT count(*)::int FROM project_tasks t
              WHERE t.project_id = pm.project_id AND t.assignee_user_id = pm.user_id AND t.column_key <> 'complete') AS open
       FROM project_members pm
      WHERE pm.project_id = $1
      ORDER BY open, pm.joined_at`,
    [project.id],
  );
  res.json({
    suggested_user_id: rows[0]?.user_id ?? null,
    open_counts: Object.fromEntries(rows.map(r => [String(r.user_id), r.open])),
    reason: "Fewest open tasks in this project",
  });
});

/* ─── Tasks ────────────────────────────────────────────────── */

router.post("/api/projects/task_create.php", async (req, res) => {
  const project = await projectFrom(req);
  const title = text(req.body?.title, "title", { max: 500, required: true });
  const description = text(req.body?.description, "description", { max: 10_000 });
  const column = req.body?.column_key ?? "todo";
  if (!COLUMNS.includes(column)) throw badRequest("invalid_column");
  const assignee = await readAssignee(req.body?.assignee_user_id ?? null, project.id);
  const badges = readLabels(req.body?.badges ?? []);

  const created = await one(
    `INSERT INTO project_tasks (project_id, title, description, column_key, assignee_user_id, badges, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb,
             (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM project_tasks WHERE project_id = $1 AND column_key = $4))
     RETURNING id`,
    [project.id, title, description, column, assignee, badges],
  );
  const task = await loadTask(created.id, project.id);
  await recordTaskEvent(task.id, req.userId, "created");
  await notifyAssignee(task, project.id, req.userId);
  res.json({ task: toTask(task) });
  void publishBoardChange(project.id, { taskId: task.id, actorId: req.userId });
});

router.post("/api/projects/task_move.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.body?.task_id, "task_id");
  const column = req.body?.column_key;
  if (!COLUMNS.includes(column)) throw badRequest("invalid_column");
  const moved = await one(
    `UPDATE project_tasks
        SET column_key = $3,
            sort_order = CASE WHEN column_key = $3 THEN sort_order
                         ELSE (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM project_tasks WHERE project_id = $2 AND column_key = $3) END,
            updated_at = now()
      WHERE id = $1 AND project_id = $2
      RETURNING id, (SELECT column_key FROM project_tasks WHERE id = $1) AS before`,
    [taskId, project.id, column],
  );
  if (!moved) throw notFound("task_not_found");
  if (column !== moved.before) await recordTaskEvent(taskId, req.userId, "moved", { from: moved.before, to: column });
  if (column === "review" && moved.before !== "review") {
    // Project owners review the work.
    const owners = await query("SELECT user_id FROM project_members WHERE project_id = $1 AND role = 'owner'", [project.id]);
    const task = await loadTask(taskId, project.id);
    await notify({
      userIds: owners.map(o => o.user_id),
      actorId: req.userId,
      type: "review_requested",
      text: "asked you to review a task",
      data: { task: taskRef(task), projectId: project.id },
    });
  }
  res.json({ ok: true });
  void publishBoardChange(project.id, { taskId, actorId: req.userId });
});

router.post("/api/projects/task_update.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.body?.task_id, "task_id");
  const before = await loadTask(taskId, project.id);
  const body = req.body || {};
  const sets = [];
  const params = [taskId, project.id];
  const set = (column, value) => {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  };
  if ("assignee_user_id" in body) set("assignee_user_id", await readAssignee(body.assignee_user_id, project.id));
  if ("title" in body) set("title", text(body.title, "title", { max: 500, required: true }));
  if ("description" in body) set("description", text(body.description, "description", { max: 10_000 }));
  if ("badges" in body) set("badges", readLabels(body.badges));
  if (sets.length) {
    await query(`UPDATE project_tasks SET ${sets.join(", ")}, updated_at = now() WHERE id = $1 AND project_id = $2`, params);
  }
  const task = await loadTask(taskId, project.id);
  if (task.assignee_user_id !== before.assignee_user_id) {
    const person = toTask(task).assignee;
    await recordTaskEvent(taskId, req.userId, "assigned", { userId: person?.user_id ?? null, name: person?.name ?? null });
  }
  const [oldLabels, newLabels] = [before, task].map(t => toTask(t).badges.map(b => b.label));
  const added = newLabels.filter(label => !oldLabels.includes(label));
  const removed = oldLabels.filter(label => !newLabels.includes(label));
  if (added.length || removed.length) await recordTaskEvent(taskId, req.userId, "labels", { added, removed });
  if (task.assignee_user_id && task.assignee_user_id !== before.assignee_user_id) {
    await notifyAssignee(task, project.id, req.userId);
  }
  res.json({ ok: true, task: toTask(task) });
  void publishBoardChange(project.id, { taskId, actorId: req.userId });
});

/* ─── Checklists ───────────────────────────────────────────── */

router.get("/api/projects/task_todos_list.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.query.task_id, "task_id");
  await loadTask(taskId, project.id);
  const todos = await query("SELECT id, text, is_done FROM project_task_todos WHERE task_id = $1 ORDER BY sort_order, id", [taskId]);
  res.json({ todos: todos.map(t => ({ id: String(t.id), text: t.text, is_done: t.is_done })), progress: await progressOf(taskId) });
});

router.post("/api/projects/task_todos_create.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.body?.task_id, "task_id");
  await loadTask(taskId, project.id);
  const todoText = text(req.body?.text, "text", { max: 500, required: true });
  const todo = await one(
    `INSERT INTO project_task_todos (task_id, text, sort_order)
     VALUES ($1, $2, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM project_task_todos WHERE task_id = $1))
     RETURNING id, text, is_done`,
    [taskId, todoText],
  );
  res.json({ todo: { id: String(todo.id), text: todo.text, is_done: todo.is_done }, progress: await progressOf(taskId) });
  void publishBoardChange(project.id, { taskId, actorId: req.userId });
});

router.post("/api/projects/task_todos_toggle.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.body?.task_id, "task_id");
  const todoId = idParam(req.body?.todo_id, "todo_id");
  await loadTask(taskId, project.id);
  const updated = await one("UPDATE project_task_todos SET is_done = $3 WHERE id = $1 AND task_id = $2 RETURNING text, is_done, (SELECT is_done FROM project_task_todos WHERE id = $1) AS before", [
    todoId,
    taskId,
    !!req.body?.is_done,
  ]);
  if (!updated) throw notFound("todo_not_found");
  if (updated.is_done !== updated.before) {
    await recordTaskEvent(taskId, req.userId, "subtask", { text: updated.text, done: updated.is_done });
  }
  res.json({ ok: true, progress: await progressOf(taskId) });
  void publishBoardChange(project.id, { taskId, actorId: req.userId });
});

/* ─── Comments ─────────────────────────────────────────────── */

const COMMENT_SELECT = `
  SELECT c.id, c.body, c.created_at, c.author_id, u.first_name, u.last_name, u.profile_image
    FROM project_task_comments c JOIN users u ON u.id = c.author_id`;

const toComment = r => ({
  id: String(r.id),
  text: r.body,
  created_at: new Date(r.created_at).toISOString(),
  author: toPerson(r.author_id, r.first_name, r.last_name, r.profile_image),
});

const toTaskEvent = r => ({
  id: String(r.id),
  type: r.type,
  data: r.data,
  created_at: new Date(r.created_at).toISOString(),
  actor: r.actor_id ? toPerson(r.actor_id, r.first_name, r.last_name, r.profile_image) : null,
});

/** "@First Last" tells that member; the assignee and everyone who commented on the task before hear about it too. */
const notifyComment = async (task, project, authorId, body) => {
  const members = await query(
    `SELECT u.id, u.first_name, u.last_name,
            (u.id = $3 OR EXISTS (SELECT 1 FROM project_task_comments c WHERE c.task_id = $2 AND c.author_id = u.id)) AS follows
       FROM project_members pm JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = $1 AND u.id <> $4`,
    [project.id, task?.id ?? null, task?.assignee_user_id ?? null, authorId],
  );
  const lower = body.toLowerCase();
  const isMentioned = m => !!fullName(m) && lower.includes(`@${fullName(m).toLowerCase()}`);
  // Both use the "mention" type: pages that are still open from before comments know it.
  const send = (people, words) =>
    notify({
      userIds: people.map(m => m.id),
      actorId: authorId,
      type: "mention",
      text: words,
      quote: body,
      data: { ...(task && { task: taskRef(task) }), projectId: project.id },
    });
  await send(members.filter(isMentioned), task ? "mentioned you in a comment" : `mentioned you in ${project.name}`);
  await send(members.filter(m => m.follows && !isMentioned(m)), "left a comment");
};

/** The newest comments on the board and on any of its tasks, oldest first, for the board's sidebar. */
router.get("/api/projects/comments_list.php", async (req, res) => {
  const project = await projectFrom(req);
  const comments = await query(
    `SELECT * FROM (
       SELECT c.id, c.task_id, c.body, c.created_at, c.author_id, u.first_name, u.last_name, u.profile_image
         FROM project_task_comments c
         LEFT JOIN project_tasks t ON t.id = c.task_id
         JOIN users u ON u.id = c.author_id
        WHERE c.project_id = $1 OR t.project_id = $1
        ORDER BY c.created_at DESC, c.id DESC LIMIT 200) newest
      ORDER BY created_at, id`,
    [project.id],
  );
  res.json({ comments: comments.map(c => ({ ...toComment(c), task_id: c.task_id && String(c.task_id) })) });
});

router.get("/api/projects/task_comments_list.php", async (req, res) => {
  const project = await projectFrom(req);
  const taskId = idParam(req.query.task_id, "task_id");
  await loadTask(taskId, project.id);
  const [comments, events, task] = await Promise.all([
    query(`${COMMENT_SELECT} WHERE c.task_id = $1 ORDER BY c.id`, [taskId]),
    query(
      `SELECT e.id, e.type, e.data, e.created_at, e.actor_id, u.first_name, u.last_name, u.profile_image
         FROM project_task_events e LEFT JOIN users u ON u.id = e.actor_id
        WHERE e.task_id = $1 ORDER BY e.id`,
      [taskId],
    ),
    one("SELECT created_at FROM project_tasks WHERE id = $1", [taskId]),
  ]);
  const history = events.map(toTaskEvent);
  // Tasks from before the history was kept.
  if (!history.some(e => e.type === "created")) {
    history.unshift({ id: "created", type: "created", data: {}, created_at: new Date(task.created_at).toISOString(), actor: null });
  }
  res.json({ comments: comments.map(toComment), events: history });
});

/** The task a comment is on, or null for one on the board itself. */
const commentTask = async (req, project) =>
  req.body?.task_id == null ? null : loadTask(idParam(req.body.task_id, "task_id"), project.id);

router.post("/api/projects/task_comments_create.php", async (req, res) => {
  const project = await projectFrom(req);
  const task = await commentTask(req, project);
  const body = text(req.body?.text, "text", { max: 2000, required: true });
  const { id } = await one("INSERT INTO project_task_comments (task_id, project_id, author_id, body) VALUES ($1, $2, $3, $4) RETURNING id", [
    task?.id ?? null,
    task ? null : project.id,
    req.userId,
    body,
  ]);
  await notifyComment(task, project, req.userId, body);
  res.json({ comment: toComment(await one(`${COMMENT_SELECT} WHERE c.id = $1`, [id])) });
  void publishBoardChange(project.id, { taskId: task?.id, actorId: req.userId });
});

router.post("/api/projects/task_comments_delete.php", async (req, res) => {
  const project = await projectFrom(req);
  const commentId = idParam(req.body?.comment_id, "comment_id");
  const task = await commentTask(req, project);
  const comment = task
    ? await one("SELECT author_id FROM project_task_comments WHERE id = $1 AND task_id = $2", [commentId, task.id])
    : await one("SELECT author_id FROM project_task_comments WHERE id = $1 AND project_id = $2", [commentId, project.id]);
  if (!comment) throw notFound("comment_not_found");
  // Your own, or any comment in a project you own.
  if (comment.author_id !== req.userId && !project.canManage) throw forbidden();
  await query("DELETE FROM project_task_comments WHERE id = $1", [commentId]);
  res.json({ ok: true });
  void publishBoardChange(project.id, { taskId: task?.id, actorId: req.userId });
});

/* ─── Linked repositories ──────────────────────────────────── */

const projectRepos = projectId =>
  query("SELECT id, repo_full_name, default_branch FROM project_repos WHERE project_id = $1 ORDER BY sort_order, id", [projectId]);

router.get("/api/projects/repos_config.php", async (req, res) => {
  const project = await projectFrom(req);
  res.json({
    repos: await projectRepos(project.id),
    can_edit: project.canManage,
    github_connected: !!(await githubToken(req.userId)),
  });
});

router.post("/api/projects/repos_config.php", async (req, res) => {
  const project = await projectFrom(req);
  if (!project.canManage) throw new HttpError(403, "forbidden", { message: "only_project_owners_may_link_repos" });
  if (!Array.isArray(req.body?.repos)) throw badRequest("project_id_and_repos_required");
  if (req.body.repos.length > 20) throw badRequest("too_many_repos");
  const repos = req.body.repos.map(r => ({
    name: readRepo(r?.repo_full_name),
    branch: text(r?.default_branch, "default_branch", { max: 200 }) || "main",
  }));
  await tx(async client => {
    await client.query("DELETE FROM project_repos WHERE project_id = $1", [project.id]);
    for (const [i, r] of repos.entries()) {
      await client.query(
        `INSERT INTO project_repos (project_id, repo_full_name, default_branch, sort_order) VALUES ($1, $2, $3, $4)
         ON CONFLICT (project_id, repo_full_name) DO NOTHING`,
        [project.id, r.name, r.branch, i],
      );
    }
  });
  res.json({ ok: true, repos: await projectRepos(project.id) });
  void publishBoardChange(project.id, { kind: "repos", actorId: req.userId });
});

router.get("/api/projects/workgraph.php", async (req, res) => {
  const project = await projectFrom(req);
  const repos = await projectRepos(project.id);
  const token = await githubToken(req.userId);
  res.json({
    repos,
    github_connected: !!token,
    by_repo: token && repos.length ? await buildWorkgraph(token, req.userId, repos) : {},
    can_edit: project.canManage,
  });
});

export default router;
