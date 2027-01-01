/** Calls to the GitHub REST API with the signed-in user's stored token. */
import { query } from "../db.js";
import { decrypt } from "./crypto.js";
import { HttpError, badRequest } from "./http.js";
import { githubIdentity } from "./users.js";

const API = "https://api.github.com";
const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;

export const readRepo = value => {
  const repo = String(value || "").trim();
  if (!REPO.test(repo) || repo.includes("..")) throw badRequest("invalid_repo");
  return repo;
};

/** The user's GitHub token, or null when GitHub is not connected. */
export const githubToken = async userId => {
  const identity = await githubIdentity(userId);
  return identity?.access_token_enc ? decrypt(identity.access_token_enc) : null;
};

export const requireGithubToken = async userId => {
  const token = await githubToken(userId);
  if (!token) throw new HttpError(401, "github_not_connected");
  return token;
};

/**
 * GET from the GitHub API. Returns `{ status, json }`. A 401 from GitHub means the token
 * was revoked: it is forgotten, so the app shows "Connect GitHub" again.
 */
export const githubGet = async (token, path, userId) => {
  const res = await fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "DevFlow",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 401 && userId) {
    await query("UPDATE user_identities SET access_token_enc = NULL WHERE user_id = $1 AND provider = 'github'", [userId]);
  }
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
};

/** Like githubGet, but turns failures into an HttpError for the route to send. */
export const githubOrFail = async (token, path, userId) => {
  const result = await githubGet(token, path, userId);
  if (result.status === 401) throw new HttpError(401, "github_not_connected");
  if (result.status === 404) throw new HttpError(404, "github_not_found");
  if (result.status === 403 || result.status === 429) throw new HttpError(429, "github_rate_limited");
  if (result.status >= 400) throw new HttpError(502, "github_api_failed");
  return result.json;
};

export const toCommit = c => {
  const message = c?.commit?.message || "";
  return {
    sha: c?.sha || "",
    short_sha: (c?.sha || "").slice(0, 7),
    message,
    title: message.split("\n")[0].trim(),
    author_name: c?.commit?.author?.name || "",
    author_email: c?.commit?.author?.email || "",
    author_date: c?.commit?.author?.date || "",
    github_login: c?.author?.login || "",
    html_url: c?.html_url || "",
    parent_sha: c?.parents?.[0]?.sha || "",
    avatar_url: c?.author?.avatar_url || "",
  };
};

/* ─── Work graph (Stack board) ─────────────────────────────── */

const workgraphCache = new Map(); // `${userId}:${repo}:${branch}` -> { at, entry }
const CACHE_MS = 60 * 1000;

const repoActivity = async (token, userId, repo, branch) => {
  const key = `${userId}:${repo}:${branch}`;
  const cached = workgraphCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.entry;

  const entry = { repo_full_name: repo, default_branch: branch, error: null, commits: [], open_prs: [], diff: null, ci: null };
  const enc = encodeURIComponent;
  const commits = await githubGet(token, `/repos/${repo}/commits?per_page=5&sha=${enc(branch)}`, userId);
  if (commits.status !== 200 || !Array.isArray(commits.json)) {
    entry.error = "commits_unavailable";
    return entry; // Not cached, so a fixed permission shows up on the next load.
  }
  entry.commits = commits.json.map(toCommit);

  const [prs, runs] = await Promise.all([
    githubGet(token, `/repos/${repo}/pulls?state=open&per_page=5&sort=updated&direction=desc`, userId),
    githubGet(token, `/repos/${repo}/actions/runs?branch=${enc(branch)}&per_page=1&exclude_pull_requests=true`, userId),
  ]);
  if (prs.status === 200 && Array.isArray(prs.json)) {
    entry.open_prs = prs.json.slice(0, 5).map(pr => ({
      number: pr.number,
      title: pr.title || "",
      html_url: pr.html_url || "",
      draft: !!pr.draft,
      user_login: pr.user?.login || "",
      updated_at: pr.updated_at || "",
    }));
  }

  if (commits.json.length >= 2) {
    const head = commits.json[0].sha;
    const base = commits.json[1].sha;
    const cmp = await githubGet(token, `/repos/${repo}/compare/${enc(base)}...${enc(head)}`, userId);
    if (cmp.status === 200 && cmp.json) {
      const files = Array.isArray(cmp.json.files) ? cmp.json.files : [];
      entry.diff = {
        base,
        head,
        base_short: base.slice(0, 7),
        head_short: head.slice(0, 7),
        status: cmp.json.status || "",
        file_count: files.length,
        additions: files.reduce((n, f) => n + (f.additions || 0), 0),
        deletions: files.reduce((n, f) => n + (f.deletions || 0), 0),
        compare_url: `https://github.com/${repo}/compare/${base.slice(0, 12)}...${head.slice(0, 12)}`,
      };
    }
  } else if (commits.json.length === 1) {
    entry.diff = { head: commits.json[0].sha, message: "single_commit", file_count: 0, additions: 0, deletions: 0 };
  }

  const run = runs.status === 200 ? runs.json?.workflow_runs?.[0] : null;
  if (run) {
    entry.ci = {
      name: run.name || "",
      conclusion: run.conclusion ?? null,
      status: run.status || "",
      html_url: run.html_url || "",
      run_attempt: run.run_attempt || 1,
    };
  } else {
    const deployments = await githubGet(token, `/repos/${repo}/deployments?per_page=1`, userId);
    const dep = deployments.status === 200 && Array.isArray(deployments.json) ? deployments.json[0] : null;
    if (dep?.id) {
      const statuses = await githubGet(token, `/repos/${repo}/deployments/${dep.id}/statuses?per_page=1`, userId);
      entry.ci = {
        name: dep.environment || "Deployment",
        conclusion: (statuses.status === 200 && statuses.json?.[0]?.state) || "unknown",
        status: "completed",
        html_url: `https://github.com/${repo}/deployments`,
        source: "deployments",
      };
    }
  }

  workgraphCache.set(key, { at: Date.now(), entry });
  if (workgraphCache.size > 1000) workgraphCache.delete(workgraphCache.keys().next().value);
  return entry;
};

/** Latest commits, open PRs, last diff and CI status for each linked repo. */
export const buildWorkgraph = async (token, userId, repos) => {
  const entries = await Promise.all(
    repos.map(r => repoActivity(token, userId, r.repo_full_name, r.default_branch || "main").catch(() => ({
      repo_full_name: r.repo_full_name,
      default_branch: r.default_branch,
      error: "github_unavailable",
      commits: [],
      open_prs: [],
      diff: null,
      ci: null,
    }))),
  );
  return Object.fromEntries(entries.map(e => [e.repo_full_name, e]));
};
