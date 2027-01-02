/** GitHub tab and Stack automation webhook. Ported from backend/api/github. */
import crypto from "node:crypto";
import express, { Router } from "express";
import { config } from "../config.js";
import { one, query } from "../db.js";
import { HttpError, badRequest } from "../lib/http.js";
import { githubOrFail, githubToken, readRepo, requireGithubToken, toCommit } from "../lib/github.js";
import { safeEqual } from "../lib/crypto.js";
import * as sample from "../seed.js";
import { notify, taskRef } from "../lib/notifications.js";
import { publishBoardChange } from "../lib/projectEvents.js";
import { recordTaskEvent } from "../lib/taskEvents.js";

const router = Router();

/**
 * Showcase only (DEMO_LOGIN=true, refused in production): a signed-in user without a GitHub
 * token sees the sample repository instead of "Connect GitHub".
 */
router.use("/api/github", async (req, res, next) => {
  if (!config.demoLogin || (await githubToken(req.userId))) return next();
  const routes = {
    "/repos.php": () => ({ repos: sample.demoRepos() }),
    "/branches.php": () => ({ branches: sample.demoBranches() }),
    "/contents.php": () => ({ contents: sample.demoContents[String(req.query.path || "")] || [] }),
    "/commits.php": () => ({ commits: sample.demoCommits() }),
    "/compare.php": () => sample.demoCompare(String(req.query.base || ""), String(req.query.head || "")),
  };
  const answer = routes[req.path];
  return answer ? res.json(answer()) : next();
});
const enc = encodeURIComponent;

const readBranch = value => {
  const branch = String(value || "").trim();
  if (branch && (branch.length > 200 || /[\s~^:?*[\\]|\.\./.test(branch))) throw badRequest("invalid_branch");
  return branch;
};

router.get("/api/github/repos.php", async (req, res) => {
  const token = await requireGithubToken(req.userId);
  const repos = await githubOrFail(token, "/user/repos?per_page=100&sort=updated", req.userId);
  res.json({
    repos: (repos || []).map(r => ({
      id: r.id,
      name: r.name,
      full_name: r.full_name,
      private: !!r.private,
      html_url: r.html_url,
      description: r.description || "",
      default_branch: r.default_branch || "main",
    })),
  });
});

router.get("/api/github/branches.php", async (req, res) => {
  const repo = readRepo(req.query.repo);
  const token = await requireGithubToken(req.userId);
  const branches = await githubOrFail(token, `/repos/${repo}/branches?per_page=100`, req.userId);
  res.json({ branches: (branches || []).map(b => ({ name: b.name, commit: b.commit?.sha || "" })) });
});

router.get("/api/github/contents.php", async (req, res) => {
  const repo = readRepo(req.query.repo);
  const branch = readBranch(req.query.branch);
  const path = String(req.query.path || "").replace(/^\/+|\/+$/g, "");
  if (path.split("/").some(part => part === "..")) throw badRequest("invalid_path");
  const token = await requireGithubToken(req.userId);
  const ref = branch ? `?ref=${enc(branch)}` : "";
  const items = await githubOrFail(token, `/repos/${repo}/contents/${path.split("/").map(enc).join("/")}${ref}`, req.userId);
  const list = Array.isArray(items) ? items : [items];
  res.json({ contents: list.map(i => ({ name: i.name, path: i.path, type: i.type || "file", size: i.size || 0 })) });
});

router.get("/api/github/commits.php", async (req, res) => {
  const repo = readRepo(req.query.repo);
  const branch = readBranch(req.query.branch);
  const perPage = Math.max(1, Math.min(Number(req.query.per_page) || 20, 100));
  const token = await requireGithubToken(req.userId);
  const params = new URLSearchParams({ per_page: String(perPage) });
  if (branch) params.set("sha", branch);
  if (req.query.path) params.set("path", String(req.query.path).slice(0, 500));
  const commits = await githubOrFail(token, `/repos/${repo}/commits?${params}`, req.userId);
  res.json({ commits: (commits || []).map(toCommit) });
});

/** Diff between two commits, or (with only `branch`) between the branch's last two commits. */
router.get("/api/github/compare.php", async (req, res) => {
  const repo = readRepo(req.query.repo);
  const token = await requireGithubToken(req.userId);
  let base = String(req.query.base || "").trim();
  let head = String(req.query.head || "").trim();
  const SHA_OR_REF = /^[\w./-]{1,200}$/;

  if (!base || !head) {
    const branch = readBranch(req.query.branch);
    const latest = await githubOrFail(
      token,
      `/repos/${repo}/commits?per_page=2${branch ? `&sha=${enc(branch)}` : ""}`,
      req.userId,
    );
    if (!Array.isArray(latest) || latest.length < 2) {
      return res.json({ base: "", head: latest?.[0]?.sha || "", status: "identical", ahead_by: 0, behind_by: 0, total_commits: 0, commits: [], files: [] });
    }
    head = latest[0].sha;
    base = latest[1].sha;
  }
  if (!SHA_OR_REF.test(base) || !SHA_OR_REF.test(head)) throw badRequest("invalid_ref");

  const data = await githubOrFail(token, `/repos/${repo}/compare/${enc(base)}...${enc(head)}`, req.userId);
  res.json({
    base,
    head,
    status: data.status || "",
    ahead_by: data.ahead_by || 0,
    behind_by: data.behind_by || 0,
    total_commits: data.total_commits || 0,
    commits: (data.commits || []).map(toCommit),
    files: (data.files || []).map(f => ({
      filename: f.filename,
      status: f.status,
      additions: f.additions || 0,
      deletions: f.deletions || 0,
      changes: f.changes || 0,
      patch: f.patch || "",
      previous_filename: f.previous_filename || "",
      blob_url: f.blob_url || "",
    })),
  });
});

/* ─── Webhook: move Stack cards from commits and pull requests ─ */

const RANK = { todo: 0, inprogress: 1, review: 2, complete: 3 };

const taskIdsIn = text => [...new Set([...String(text).matchAll(/\bDF-(\d+)\b/gi)].map(m => Number(m[1])).filter(n => n > 0))];

/** Moves the task forward to `target` (never backwards), if its project links `repo`. */
const moveForward = async (taskId, repo, target) => {
  const task = await one(
    `SELECT t.id, t.project_id, t.column_key FROM project_tasks t
       JOIN project_repos pr ON pr.project_id = t.project_id AND lower(pr.repo_full_name) = lower($2)
      WHERE t.id = $1`,
    [taskId, repo],
  );
  if (!task) return null;
  if (RANK[task.column_key] >= RANK[target]) return { task_id: taskId, moved: false, from: task.column_key, to: target };
  await query(
    `UPDATE project_tasks
        SET column_key = $2,
            sort_order = (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM project_tasks WHERE project_id = $3 AND column_key = $2),
            updated_at = now()
      WHERE id = $1`,
    [taskId, target, task.project_id],
  );
  await recordTaskEvent(taskId, null, "moved", { from: task.column_key, to: target, github: true });
  // Boards open on this project move the card straight away.
  await publishBoardChange(task.project_id, { taskId });
  return { task_id: taskId, project_id: task.project_id, moved: true, from: task.column_key, to: target };
};

export const webhookRouter = Router();

webhookRouter.post(
  ["/api/github/webhook.php", "/api/github/webhook"],
  express.raw({ type: "*/*", limit: "5mb" }),
  async (req, res) => {
    const secret = config.github.webhookSecret.trim();
    if (!secret) throw new HttpError(503, "webhook_not_configured");
    const signature = req.get("x-hub-signature-256") || "";
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const expected = `sha256=${crypto.createHmac("sha256", secret).update(raw).digest("hex")}`;
    if (!signature.startsWith("sha256=") || !safeEqual(signature, expected)) throw new HttpError(401, "bad_signature");

    let payload;
    try {
      payload = JSON.parse(raw.toString("utf8"));
    } catch {
      throw badRequest("invalid_json");
    }
    const event = req.get("x-github-event") || "";
    const repo = payload?.repository?.full_name;
    if (event === "ping") return res.json({ ok: true, event });
    if (!repo) throw badRequest("missing_repo");

    const results = [];
    if (event === "push") {
      const commits = Array.isArray(payload.commits) ? payload.commits : [];
      const text = [payload.ref || "", ...commits.map(c => c?.message || "")].join("\n");
      for (const id of taskIdsIn(text)) {
        const r = await moveForward(id, repo, "inprogress");
        if (!r) continue;
        results.push({ ...r, action: "push->inprogress" });
        // Tell the assignee which commit touched their task.
        const task = await one("SELECT id, title, column_key, project_id, assignee_user_id FROM project_tasks WHERE id = $1", [id]);
        const commit = commits.find(c => taskIdsIn(c?.message || "").includes(id)) || commits[commits.length - 1];
        if (task?.assignee_user_id && commit) {
          await notify({
            userIds: [task.assignee_user_id],
            type: "github_push",
            text: `pushed to ${repo.split("/")[1] || repo}`,
            data: {
              actorName: payload.sender?.login || commit.author?.username || commit.author?.name || "GitHub",
              commit: { sha: String(commit.id || "").slice(0, 7), message: String(commit.message || "").split("\n")[0].slice(0, 200) },
              task: taskRef(task),
              projectId: task.project_id,
            },
          });
        }
      }
    } else if (event === "pull_request") {
      const { action } = payload;
      const pr = payload.pull_request || {};
      let target = null;
      if (["opened", "reopened", "synchronize", "ready_for_review"].includes(action)) target = pr.draft ? "inprogress" : "review";
      if (action === "closed" && pr.merged) target = "complete";
      if (target) {
        for (const id of taskIdsIn(`${pr.title || ""}\n${pr.body || ""}\n${pr.head?.ref || ""}`)) {
          const r = await moveForward(id, repo, target);
          if (r) results.push({ ...r, action: `pull_request:${action}->${target}` });
        }
      }
    }
    res.json({ ok: true, event, delivery: req.get("x-github-delivery") || "", repo, results });
  },
);

export default router;
