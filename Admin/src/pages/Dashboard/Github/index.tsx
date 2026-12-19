import React, { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { createSelector } from "reselect";
import { format, formatDistanceToNow } from "date-fns";
import AppSimpleBar from "../../../components/AppSimpleBar";
import Loader from "../../../components/Loader";
import { setGithubStatus } from "../../../redux/actions";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "";

interface Repo {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  description: string;
  default_branch: string;
}

interface Branch {
  name: string;
  commit: string;
}

interface ContentItem {
  name: string;
  path: string;
  type: string;
  size: number;
}

interface CommitItem {
  sha: string;
  short_sha: string;
  message: string;
  title: string;
  author_name: string;
  author_email?: string;
  author_date: string;
  github_login: string;
  html_url?: string;
}

interface CompareFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  changes: number;
  patch: string;
  previous_filename: string;
  blob_url: string;
}

interface CompareData {
  base: string;
  head: string;
  status: string;
  ahead_by: number;
  behind_by: number;
  total_commits: number;
  commits: CommitItem[];
  files: CompareFile[];
}

type Mode = "files" | "review" | "history";

/* ─── Helpers ──────────────────────────────────────────────── */

const timeAgo = (iso: string): string => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "";
  return formatDistanceToNow(d, { addSuffix: true }).replace("about ", "");
};

const formatSize = (bytes: number): string => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const initials = (name: string): string =>
  (name || "?")
    .split(/[\s\-_.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

const commitDay = (iso: string): string => {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return "Earlier";
  return format(d, "MMM d, yyyy");
};

const Avatar = ({ name, size = 20 }: { name: string; size?: number }) => (
  <span
    className="gh-avatar"
    style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    aria-hidden="true"
  >
    {initials(name)}
  </span>
);

/** Folders get the filled folder icon, everything else a plain file icon. */
const fileIcon = (item: ContentItem): string => (item.type === "dir" ? "bx bxs-folder" : "bx bx-file-blank");

const STATUS_LABEL: Record<string, { letter: string; tone: string }> = {
  added: { letter: "A", tone: "green" },
  modified: { letter: "M", tone: "orange" },
  changed: { letter: "M", tone: "orange" },
  removed: { letter: "D", tone: "red" },
  deleted: { letter: "D", tone: "red" },
  renamed: { letter: "R", tone: "blue" },
  copied: { letter: "C", tone: "blue" },
};

const StatusTile = ({ status }: { status: string }) => {
  const s = STATUS_LABEL[status] || { letter: "•", tone: "gray" };
  return (
    <span className={`gh-status gh-status--${s.tone}`} title={status}>
      {s.letter}
    </span>
  );
};

const EmptyState = ({ icon, title, children }: { icon: string; title: string; children?: React.ReactNode }) => (
  <div className="gh-empty">
    <div className="gh-empty__icon">
      <i className={icon} />
    </div>
    <h5 className="gh-empty__title">{title}</h5>
    {children && <p className="gh-empty__text">{children}</p>}
  </div>
);

const lineRowClass = (line: string): string => {
  if (line.startsWith("+") && !line.startsWith("+++")) return "gh-diff-line gh-diff-line--add";
  if (line.startsWith("-") && !line.startsWith("---")) return "gh-diff-line gh-diff-line--del";
  if (line.startsWith("@@")) return "gh-diff-line gh-diff-line--hunk";
  return "gh-diff-line";
};

const DiffPreview = ({ file }: { file: CompareFile }) => {
  const patch = file.patch;
  const [copied, setCopied] = useState(false);
  const parts = file.filename.split("/");
  const base = parts.pop();

  const copyPatch = () => {
    if (!patch) return;
    navigator.clipboard.writeText(patch).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="gh-panel gh-diff">
      <div className="gh-diff__head">
        <StatusTile status={file.status} />
        <div className="gh-diff__title min-w-0">
          <div className="gh-diff__name text-truncate" title={file.filename}>
            {base}
          </div>
          <div className="gh-diff__path text-truncate">
            {file.previous_filename && file.previous_filename !== file.filename
              ? `Renamed from ${file.previous_filename}`
              : parts.join("/") || "/"}
          </div>
        </div>
        <span className="gh-diff__nums">
          <span className="is-add">+{file.additions}</span>
          <span className="is-del">−{file.deletions}</span>
        </span>
        {patch && (
          <button type="button" className="gh-round-btn" onClick={copyPatch} title={copied ? "Copied" : "Copy patch"}>
            <i className={copied ? "bx bx-check" : "bx bx-copy"} />
          </button>
        )}
        {file.blob_url && (
          <button
            type="button"
            className="gh-round-btn"
            onClick={() => window.open(file.blob_url, "_blank")}
            title="Open on GitHub"
          >
            <i className="bx bx-link-external" />
          </button>
        )}
      </div>

      {patch ? (
        <div className="gh-diff__body">
          <table className="gh-diff__table">
            <tbody>
              {patch.split("\n").map((line, idx) => (
                <tr key={`${idx}-${line.slice(0, 24)}`} className={lineRowClass(line)}>
                  <td className="gh-diff__ln">{idx + 1}</td>
                  <td className="gh-diff__code">
                    <pre>{line || " "}</pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="bx bx-file-blank" title="No preview">
          This is a binary or very large change. Open it on GitHub to see the full diff.
        </EmptyState>
      )}
    </div>
  );
};

/* ─── Page ─────────────────────────────────────────────────── */

const Github = () => {
  const dispatch = useDispatch();
  const { githubConnected, githubUsername } = useSelector(
    createSelector(
      (state: any) => state.Github,
      (g) => ({ githubConnected: g.connected as boolean, githubUsername: g.username as string | null })
    )
  );
  const [repos, setRepos] = useState<Repo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [repoQuery, setRepoQuery] = useState("");
  const [selectedRepo, setSelectedRepo] = useState<Repo | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [branchLoading, setBranchLoading] = useState(false);
  const [contentsLoading, setContentsLoading] = useState(false);
  const [currentBranch, setCurrentBranch] = useState<string>("");
  const [currentPath, setCurrentPath] = useState<string>("");
  const [syncedOnce, setSyncedOnce] = useState(false);
  const [mode, setMode] = useState<Mode>("files");
  const [commits, setCommits] = useState<CommitItem[]>([]);
  const [commitsLoading, setCommitsLoading] = useState(false);
  const [baseSha, setBaseSha] = useState("");
  const [headSha, setHeadSha] = useState("");
  const [compareData, setCompareData] = useState<CompareData | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<CompareFile | null>(null);

  useEffect(() => {
    if (!BACKEND_URL || githubConnected || syncedOnce) return;
    setSyncedOnce(true);
    fetch(`${BACKEND_URL}/auth/me.php`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.github_connected === true) {
          dispatch(setGithubStatus(true, data.github_username ?? null));
        }
      })
      .catch(() => {});
  }, [BACKEND_URL, githubConnected, syncedOnce, dispatch]);

  useEffect(() => {
    if (!BACKEND_URL || !githubConnected) return;
    setLoading(true);
    setError(null);
    fetch(`${BACKEND_URL}/api/github/repos.php`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load repos");
        return res.json();
      })
      .then((data) => {
        setRepos(data.repos || []);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [githubConnected]);

  const loadCommits = (repoFullName: string, branch: string) => {
    if (!BACKEND_URL) return;
    setCommitsLoading(true);
    setCompareError(null);
    setCompareData(null);
    setSelectedFile(null);
    fetch(
      `${BACKEND_URL}/api/github/commits.php?repo=${encodeURIComponent(repoFullName)}&branch=${encodeURIComponent(branch)}&per_page=30`,
      { credentials: "include" }
    )
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load commits");
        return res.json();
      })
      .then((data) => {
        const list: CommitItem[] = data.commits || [];
        setCommits(list);
        const autoHead = list[0]?.sha || "";
        const autoBase = list[1]?.sha || "";
        setHeadSha(autoHead);
        setBaseSha(autoBase);
        if (autoHead && autoBase) {
          loadCompare(repoFullName, autoBase, autoHead, branch);
        }
      })
      .catch((e) => setCompareError(e.message))
      .finally(() => setCommitsLoading(false));
  };

  const loadCompare = (repoFullName: string, base: string, head: string, branch: string) => {
    if (!BACKEND_URL) return;
    setCompareLoading(true);
    setCompareError(null);
    const query =
      base && head
        ? `repo=${encodeURIComponent(repoFullName)}&base=${encodeURIComponent(base)}&head=${encodeURIComponent(head)}`
        : `repo=${encodeURIComponent(repoFullName)}&branch=${encodeURIComponent(branch)}`;
    fetch(`${BACKEND_URL}/api/github/compare.php?${query}`, { credentials: "include" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to compare diff");
        return res.json();
      })
      .then((data) => {
        setCompareData(data);
        setSelectedFile(data.files?.[0] || null);
      })
      .catch((e) => setCompareError(e.message))
      .finally(() => setCompareLoading(false));
  };

  const loadBranches = (repo: Repo) => {
    setSelectedRepo(repo);
    setBranches([]);
    setContents([]);
    setCurrentPath("");
    setMode("files");
    setCommits([]);
    setBaseSha("");
    setHeadSha("");
    setCompareData(null);
    setSelectedFile(null);
    setCompareError(null);
    if (!BACKEND_URL) return;
    setBranchLoading(true);
    fetch(`${BACKEND_URL}/api/github/branches.php?repo=${encodeURIComponent(repo.full_name)}`, {
      credentials: "include",
    })
      .then((res) => res.json())
      .then((data) => {
        setBranches(data.branches || []);
        const def = data.branches?.find((b: Branch) => b.name === repo.default_branch) || data.branches?.[0];
        if (def) {
          setCurrentBranch(def.name);
          loadContents(repo.full_name, def.name, "");
          loadCommits(repo.full_name, def.name);
        }
      })
      .finally(() => setBranchLoading(false));
  };

  const loadContents = (fullName: string, branch: string, path: string) => {
    setCurrentBranch(branch);
    setCurrentPath(path);
    if (!BACKEND_URL) return;
    setContentsLoading(true);
    const url = `${BACKEND_URL}/api/github/contents.php?repo=${encodeURIComponent(fullName)}&branch=${encodeURIComponent(branch)}${path ? "&path=" + encodeURIComponent(path) : ""}`;
    fetch(url, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => setContents(data.contents || []))
      .finally(() => setContentsLoading(false));
  };

  const openFolder = (path: string) => {
    if (!selectedRepo) return;
    loadContents(selectedRepo.full_name, currentBranch || selectedRepo.default_branch, path);
  };

  const onBranchChange = (branch: string) => {
    if (!selectedRepo) return;
    loadContents(selectedRepo.full_name, branch, "");
    loadCommits(selectedRepo.full_name, branch);
  };

  const handleConnect = () => {
    if (BACKEND_URL) {
      window.location.href = `${BACKEND_URL.replace(/\/$/, "")}/auth/github/index.php`;
    }
  };

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) => r.name.toLowerCase().includes(q) || (r.description || "").toLowerCase().includes(q)
    );
  }, [repos, repoQuery]);

  const sortedContents = useMemo(
    () =>
      [...(contents || [])].sort((a, b) => {
        if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [contents]
  );

  const compareTotals = useMemo(() => {
    if (!compareData) return { additions: 0, deletions: 0 };
    return compareData.files.reduce(
      (acc, f) => ({ additions: acc.additions + f.additions, deletions: acc.deletions + f.deletions }),
      { additions: 0, deletions: 0 }
    );
  }, [compareData]);

  const repoUrl = (repo: Repo) =>
    repo.html_url && repo.html_url !== "#" ? repo.html_url : `https://github.com/${repo.full_name}`;

  const ownerOf = (repo: Repo) => repo.full_name.split("/")[0] || githubUsername || "";

  /* ─── Sidebar ─── */

  const renderSidebar = () => (
    <aside className={`gh-sidebar ${selectedRepo ? "has-selection" : ""}`}>
      <div className="gh-sidebar__head">
        <h4 className="gh-sidebar__title">
          <i className="bx bxl-github" />
          GitHub
        </h4>
        {githubUsername && <span className="gh-sidebar__user">{githubUsername}</span>}
      </div>

      <label className="gh-search">
        <i className="bx bx-search" />
        <input
          type="search"
          placeholder="Find a repository…"
          value={repoQuery}
          onChange={(e) => setRepoQuery(e.target.value)}
          aria-label="Search repositories"
        />
      </label>

      <div className="gh-sidebar__label">
        Repositories
        {!loading && <span>{filteredRepos.length}</span>}
      </div>

      <AppSimpleBar className="gh-sidebar__scroll" style={{ height: "100%", maxHeight: "100%" }}>
        {loading && <Loader />}
        {!loading && error && <p className="gh-sidebar__note gh-sidebar__note--error">{error}</p>}
        {!loading && !error && filteredRepos.length === 0 && (
          <p className="gh-sidebar__note">
            {repos.length ? `No repositories match “${repoQuery}”.` : "No repositories yet."}
          </p>
        )}

        <ul className="gh-nav">
          {filteredRepos.map((repo) => {
            const active = selectedRepo?.id === repo.id;
            return (
              <li key={repo.id}>
                <button
                  type="button"
                  className={`gh-nav__item ${active ? "is-active" : ""}`}
                  onClick={() => loadBranches(repo)}
                  aria-current={active ? "true" : undefined}
                  title={repo.full_name}
                >
                  <i className={repo.private ? "bx bx-lock-alt" : "bx bx-book"} />
                  <span className="gh-nav__label">
                    <span className="gh-nav__owner">{ownerOf(repo)}/</span>
                    <span className="gh-nav__name">{repo.name}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </AppSimpleBar>
    </aside>
  );

  /* ─── Repo header + tabs ─── */

  const renderHeader = (repo: Repo) => {
    const tabs: [Mode, string, string, number | null][] = [
      ["files", "Code", "bx bx-code-alt", null],
      ["review", "Changes", "bx bx-git-compare", compareData ? compareData.files.length : null],
      ["history", "Commits", "bx bx-history", commitsLoading ? null : commits.length],
    ];
    return (
      <header className="gh-header">
        <div className="gh-header__row">
          <button type="button" className="gh-header__back" onClick={() => setSelectedRepo(null)} aria-label="Back">
            <i className="bx bx-chevron-left" />
          </button>
          <i className={`gh-header__icon ${repo.private ? "bx bx-lock-alt" : "bx bx-book"}`} />
          <div className="gh-header__title min-w-0">
            <button type="button" className="gh-header__owner" onClick={() => setSelectedRepo(null)}>
              {ownerOf(repo)}
            </button>
            <span className="gh-header__slash">/</span>
            <a className="gh-header__name text-truncate" href={repoUrl(repo)} target="_blank" rel="noreferrer">
              {repo.name}
            </a>
            <span className="gh-label">{repo.private ? "Private" : "Public"}</span>
          </div>

          <div className="gh-header__actions">
            <label className="gh-select" title="Switch branch">
              <i className="bx bx-git-branch" />
              <select
                value={currentBranch}
                disabled={branchLoading || branches.length === 0}
                onChange={(e) => onBranchChange(e.target.value)}
                aria-label="Branch"
              >
                {branches.length === 0 && <option value="">{branchLoading ? "Loading…" : "—"}</option>}
                {branches.map((b) => (
                  <option key={b.name} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
              <i className="bx bx-chevron-down gh-select__caret" />
            </label>
            <a className="gh-btn" href={repoUrl(repo)} target="_blank" rel="noreferrer">
              <i className="bx bx-link-external" />
              <span>View on GitHub</span>
            </a>
          </div>
        </div>

        <nav className="gh-tabs" role="tablist">
          {tabs.map(([key, label, icon, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              className={`gh-tabs__tab ${mode === key ? "is-active" : ""}`}
              onClick={() => setMode(key)}
            >
              <i className={icon} />
              {label}
              {count !== null && <span className="gh-counter">{count}</span>}
            </button>
          ))}
        </nav>
      </header>
    );
  };

  /* ─── Code ─── */

  const renderCode = (repo: Repo) => {
    const latest = commits[0];
    const branch = currentBranch || repo.default_branch;
    const segments = currentPath.split("/").filter(Boolean);

    return (
      <div className="gh-page">
        {segments.length > 0 && (
          <nav className="gh-crumbs" aria-label="Path">
            <button type="button" onClick={() => openFolder("")}>
              {repo.name}
            </button>
            {segments.map((seg, i) => {
              const path = segments.slice(0, i + 1).join("/");
              const last = i === segments.length - 1;
              return (
                <React.Fragment key={path}>
                  <span className="gh-crumbs__sep">/</span>
                  {last ? (
                    <strong>{seg}</strong>
                  ) : (
                    <button type="button" onClick={() => openFolder(path)}>
                      {seg}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        <div className="gh-box">
          {latest && (
            <div className="gh-box__header gh-latest">
              <Avatar name={latest.github_login || latest.author_name} />
              <strong>{latest.github_login || latest.author_name}</strong>
              <span className="gh-latest__msg text-truncate" title={latest.title || latest.message}>
                {latest.title || latest.message}
              </span>
              <span className="gh-latest__meta">
                <code>{latest.short_sha}</code>
                <span>·</span>
                <span>{timeAgo(latest.author_date)}</span>
              </span>
              <button type="button" className="gh-latest__history" onClick={() => setMode("history")}>
                <i className="bx bx-history" />
                <strong>{commits.length}</strong> commits
              </button>
            </div>
          )}

          {contentsLoading ? (
            <div className="py-5">
              <Loader />
            </div>
          ) : (
            <table className="gh-table">
              <tbody>
                {currentPath && (
                  <tr onClick={() => openFolder(currentPath.split("/").slice(0, -1).join("/"))}>
                    <td className="gh-table__icon" />
                    <td colSpan={2}>
                      <span className="gh-table__link">..</span>
                    </td>
                  </tr>
                )}
                {sortedContents.map((item) => {
                  const isDir = item.type === "dir";
                  const open = () =>
                    isDir
                      ? openFolder(item.path)
                      : window.open(`https://github.com/${repo.full_name}/blob/${branch}/${item.path}`, "_blank");
                  return (
                    <tr key={item.path} onClick={open}>
                      <td className="gh-table__icon">
                        <i className={`${fileIcon(item)} ${isDir ? "is-dir" : ""}`} />
                      </td>
                      <td>
                        <button type="button" className="gh-table__link" onClick={(e) => (e.stopPropagation(), open())}>
                          {item.name}
                        </button>
                      </td>
                      <td className="gh-table__right">{isDir ? "" : formatSize(item.size)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {!contentsLoading && !currentPath && sortedContents.length === 0 && (
            <EmptyState icon="bx bx-folder-open" title="This repository is empty" />
          )}
        </div>
      </div>
    );
  };

  /* ─── Changes ─── */

  const renderChanges = (repo: Repo) => (
    <div className="gh-page">
      <div className="gh-compare-bar">
        {(
          [
            ["base", baseSha, setBaseSha],
            ["compare", headSha, setHeadSha],
          ] as [string, string, (v: string) => void][]
        ).map(([label, value, set], i) => (
          <React.Fragment key={label}>
            {i === 1 && <i className="bx bx-left-arrow-alt gh-compare-bar__arrow" />}
            <label className="gh-select gh-select--commit" title={`${label} commit`}>
              <span className="gh-select__prefix">{label}:</span>
              <select value={value} onChange={(e) => set(e.target.value)} disabled={commitsLoading}>
                <option value="">Choose a commit…</option>
                {commits.map((c) => (
                  <option key={`${label}-${c.sha}`} value={c.sha}>
                    {c.short_sha} {c.title}
                  </option>
                ))}
              </select>
              <i className="bx bx-chevron-down gh-select__caret" />
            </label>
          </React.Fragment>
        ))}
        <button
          type="button"
          className="gh-btn gh-btn--primary"
          disabled={!baseSha || !headSha || compareLoading}
          onClick={() => loadCompare(repo.full_name, baseSha, headSha, currentBranch || repo.default_branch)}
        >
          {compareLoading ? "Comparing…" : "Compare"}
        </button>
      </div>
      {compareError && <p className="gh-note gh-note--error">{compareError}</p>}

      {compareLoading ? (
        <div className="py-5">
          <Loader />
        </div>
      ) : !compareData ? (
        <div className="gh-box">
          <EmptyState icon="bx bx-git-compare" title="Compare changes">
            Choose two commits to see what changed between them.
          </EmptyState>
        </div>
      ) : (
        <>
          <p className="gh-summary">
            Showing <strong>{compareData.files.length} changed {compareData.files.length === 1 ? "file" : "files"}</strong>{" "}
            across {compareData.total_commits} {compareData.total_commits === 1 ? "commit" : "commits"} with{" "}
            <strong className="is-add">
              {compareTotals.additions} {compareTotals.additions === 1 ? "addition" : "additions"}
            </strong>{" "}
            and{" "}
            <strong className="is-del">
              {compareTotals.deletions} {compareTotals.deletions === 1 ? "deletion" : "deletions"}
            </strong>
            .
          </p>

          <div className="gh-split">
            <div className="gh-box gh-split__side">
              <ul className="gh-filelist">
                {compareData.files.map((f) => {
                  const parts = f.filename.split("/");
                  const base = parts.pop();
                  const active = selectedFile?.filename === f.filename;
                  return (
                    <li key={f.filename}>
                      <button
                        type="button"
                        className={active ? "is-active" : ""}
                        onClick={() => setSelectedFile(f)}
                        title={f.filename}
                      >
                        <StatusTile status={f.status} />
                        <span className="gh-filelist__name min-w-0">
                          <span className="text-truncate">{base}</span>
                          <small className="text-truncate">{parts.join("/") || "/"}</small>
                        </span>
                        <span className="gh-nums">
                          <span className="is-add">+{f.additions}</span>
                          <span className="is-del">−{f.deletions}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="gh-split__main">
              {selectedFile ? (
                <DiffPreview file={selectedFile} />
              ) : (
                <div className="gh-box">
                  <EmptyState icon="bx bx-check" title={compareData.files.length ? "Select a file" : "No changes"}>
                    {compareData.files.length
                      ? "Choose a file on the left to see its diff."
                      : "These two commits are identical."}
                  </EmptyState>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );

  /* ─── Commits ─── */

  const renderHistory = () => {
    const groups: { label: string; items: CommitItem[] }[] = [];
    commits.forEach((c) => {
      const label = commitDay(c.author_date);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(c);
      else groups.push({ label, items: [c] });
    });

    if (commitsLoading) {
      return (
        <div className="gh-page py-5">
          <Loader />
        </div>
      );
    }

    return (
      <div className="gh-page">
        {commits.length === 0 ? (
          <div className="gh-box">
            <EmptyState icon="bx bx-history" title="No commits yet" />
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.label} className="gh-commits">
              <h6 className="gh-commits__day">
                <i className="bx bx-git-commit" />
                Commits on {g.label}
              </h6>
              <div className="gh-box">
                {g.items.map((c) => {
                  const who = c.github_login || c.author_name;
                  const link = c.html_url && c.html_url !== "#" ? c.html_url : "";
                  return (
                    <div key={c.sha} className="gh-commit">
                      <div className="gh-commit__body min-w-0">
                        {link ? (
                          <a className="gh-commit__title text-truncate" href={link} target="_blank" rel="noreferrer">
                            {c.title || c.message}
                          </a>
                        ) : (
                          <span className="gh-commit__title text-truncate">{c.title || c.message}</span>
                        )}
                        <span className="gh-commit__meta">
                          <Avatar name={who} size={16} />
                          <strong>{who}</strong> committed {timeAgo(c.author_date)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="gh-sha"
                        title="Copy full SHA"
                        onClick={() => navigator.clipboard?.writeText(c.sha)}
                      >
                        {c.short_sha}
                        <i className="bx bx-copy" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </div>
    );
  };

  /* ─── Repository list (no repo selected) ─── */

  const renderOverview = () => (
    <AppSimpleBar className="gh-main__scroll" style={{ height: "100%", maxHeight: "100%" }}>
      <div className="gh-page">
        <div className="gh-page__head">
          <h3>Repositories</h3>
          {!loading && <span className="gh-counter">{filteredRepos.length}</span>}
        </div>

        {loading ? (
          <Loader />
        ) : (
          <div className="gh-box">
            {filteredRepos.length === 0 ? (
              <EmptyState icon="bx bx-book" title="No repositories found" />
            ) : (
              filteredRepos.map((repo) => (
                <div key={repo.id} className="gh-repo-row">
                  <div className="min-w-0">
                    <div className="gh-repo-row__title">
                      <button type="button" onClick={() => loadBranches(repo)}>
                        {repo.name}
                      </button>
                      <span className="gh-label">{repo.private ? "Private" : "Public"}</span>
                    </div>
                    {repo.description && <p className="gh-repo-row__desc">{repo.description}</p>}
                    <div className="gh-repo-row__meta">
                      <span>
                        <i className="bx bx-git-branch" />
                        {repo.default_branch}
                      </span>
                      <span>{repo.full_name}</span>
                    </div>
                  </div>
                  <button type="button" className="gh-btn gh-btn--sm" onClick={() => loadBranches(repo)}>
                    Open
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppSimpleBar>
  );

  const renderMain = () => (
    <main className="gh-main">
      {!selectedRepo ? (
        renderOverview()
      ) : (
        <>
          {renderHeader(selectedRepo)}
          <AppSimpleBar className="gh-main__scroll" style={{ height: "100%", maxHeight: "100%" }}>
            {mode === "files" && renderCode(selectedRepo)}
            {mode === "review" && renderChanges(selectedRepo)}
            {mode === "history" && renderHistory()}
          </AppSimpleBar>
        </>
      )}
    </main>
  );

  /* ─── Not connected ─── */

  if (!BACKEND_URL || !githubConnected) {
    const configured = !!BACKEND_URL;
    return (
      <div className="github-main-workspace gh-welcome">
        <div className="gh-welcome__inner">
          <i className={`gh-welcome__icon ${configured ? "bx bxl-github" : "bx bx-plug"}`} />
          <h2 className="gh-welcome__title">{configured ? "Connect your GitHub account" : "Backend not configured"}</h2>
          <p className="gh-welcome__text">
            {configured ? (
              "Browse repositories, compare commits and review diffs without leaving your workspace."
            ) : (
              <>
                Set <code>VITE_BACKEND_URL</code> in your <code>.env</code> file to enable GitHub.
              </>
            )}
          </p>
          {configured && (
            <>
              <button type="button" className="gh-btn gh-btn--primary gh-btn--lg" onClick={handleConnect}>
                <i className="bx bxl-github" />
                Connect GitHub
              </button>
              <p className="gh-welcome__fine">You'll be redirected to GitHub to authorize DevFlow.</p>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="github-main-workspace gh-shell">
      {renderSidebar()}
      {renderMain()}
    </div>
  );
};

export default Github;
