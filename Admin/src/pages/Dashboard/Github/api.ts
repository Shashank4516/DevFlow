import { useCallback, useEffect, useState } from "react";

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");

export interface Repo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  description: string;
  default_branch: string;
}

export interface Branch {
  name: string;
  commit: string;
}

export interface ContentItem {
  name: string;
  path: string;
  type: string;
  size: number;
}

export interface CommitItem {
  sha: string;
  short_sha: string;
  message: string;
  title: string;
  author_name: string;
  author_date: string;
  github_login: string;
  html_url?: string;
  /** Empty for a first commit; missing when the server doesn't send it yet. */
  parent_sha?: string;
  avatar_url?: string;
}

export interface CompareFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch: string;
  previous_filename: string;
  blob_url: string;
}

export interface CompareData {
  base: string;
  head: string;
  total_commits: number;
  commits: CommitItem[];
  files: CompareFile[];
}

const MESSAGES: Record<number, string> = {
  401: "Your GitHub connection has expired.",
  404: "GitHub couldn’t find this. It may have been moved or deleted.",
  429: "GitHub’s request limit was reached. Try again in a few minutes.",
};

export const githubPath = (endpoint: string, params: Record<string, string> = {}) =>
  `/api/github/${endpoint}.php?${new URLSearchParams(params)}`;

interface Result<T> {
  data: T | null;
  error: string | null;
  isLoading: boolean;
  retry: () => void;
}

/**
 * Loads a GitHub endpoint, or nothing while `path` is null. An answer that arrives after the
 * path has changed is dropped, so a slow repository can't show up under a newer choice.
 */
export const useGithub = <T,>(path: string | null, onDisconnected: () => void): Result<T> => {
  const [state, setState] = useState<{ path: string | null; data: T | null; error: string | null }>({
    path: null,
    data: null,
    error: null,
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!path) return undefined;
    let isCurrent = true;
    fetch(`${BACKEND_URL}${path}`, { credentials: "include" })
      .then(async res => {
        if (res.ok) return res.json();
        const body = await res.json().catch(() => null);
        if (isCurrent && body?.error === "github_not_connected") onDisconnected();
        throw new Error(MESSAGES[res.status] || "GitHub didn’t respond. Try again.");
      })
      .then(data => isCurrent && setState({ path, data, error: null }))
      .catch(
        (e: Error) =>
          isCurrent &&
          setState({
            path,
            data: null,
            // A dropped connection throws a TypeError with a browser-specific message.
            error: e instanceof TypeError ? "You seem to be offline. Try again." : e.message,
          })
      );
    return () => {
      isCurrent = false;
    };
  }, [path, attempt, onDisconnected]);

  const retry = useCallback(() => {
    setState({ path: null, data: null, error: null });
    setAttempt(n => n + 1);
  }, []);

  const isCurrent = path !== null && state.path === path;
  return {
    data: isCurrent ? state.data : null,
    error: isCurrent ? state.error : null,
    isLoading: path !== null && !isCurrent,
    retry,
  };
};

/** The commit a commit is compared with to show what it changed. */
export const parentOf = (commit: CommitItem, commits: CommitItem[]): string =>
  commit.parent_sha ?? commits[commits.indexOf(commit) + 1]?.sha ?? "";

export const authorOf = (commit: CommitItem) => commit.author_name || commit.github_login || "Unknown";

/** "DF-105: add a thing" as its task and its title. */
export const splitTitle = (commit: CommitItem) => {
  const title = commit.title || commit.message;
  const match = /^(DF-\d+)\s*[:-]\s*(.+)$/i.exec(title);
  return match ? { task: match[1].toUpperCase(), title: match[2][0].toUpperCase() + match[2].slice(1) } : { task: "", title };
};
