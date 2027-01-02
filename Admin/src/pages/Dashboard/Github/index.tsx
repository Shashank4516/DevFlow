import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, ChevronRight, ExternalLink, GitBranch, GitCommitHorizontal, Lock, Search, X } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { createSelector } from "reselect";

import GitHubMark from "../../../components/GitHubMark";
import { setGithubStatus } from "../../../redux/actions";
import { PillSelect } from "../Stack/PillSelect";
import { Changes } from "./Changes";
import { CodeBrowser } from "./CodeBrowser";
import { CommitList } from "./CommitList";
import {
  githubPath,
  parentOf,
  useGithub,
  type Branch,
  type CommitItem,
  type CompareData,
  type ContentItem,
  type Repo,
} from "./api";
import { SkeletonDiff, SkeletonTable } from "../../../components/Skeleton";
import { Empty, Failed } from "./parts";
import { RepoBot } from "./RepoBot";

const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");

type View = "commits" | "changes" | "code";

const VIEWS: { key: View; label: string }[] = [
  { key: "commits", label: "Commits" },
  { key: "changes", label: "Changes" },
  { key: "code", label: "Code" },
];

const githubSelector = createSelector(
  (state: any) => state.Github,
  github => ({ isConnected: github.connected as boolean, username: github.username as string | null })
);

const SearchBox = ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
  <label className="tm-search">
    <Search strokeWidth={1.75} aria-hidden="true" />
    <input
      type="text"
      placeholder={`${label}…`}
      aria-label={label}
      autoComplete="off"
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={e => {
        if (e.key === "Escape") onChange("");
      }}
    />
    {value && (
      <button type="button" aria-label="Clear search" onClick={() => onChange("")}>
        <X aria-hidden="true" />
      </button>
    )}
  </label>
);

/* ─── One repository ──────────────────────────────────────── */

interface RepositoryProps {
  repo: Repo;
  repos: Repo[];
  onSelectRepo: (repo: Repo | null) => void;
  onDisconnected: () => void;
}

const Repository = ({ repo, repos, onSelectRepo, onDisconnected }: RepositoryProps) => {
  const [view, setView] = useState<View>("commits");
  const [chosenBranch, setChosenBranch] = useState("");
  const [path, setPath] = useState("");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<{ base: string; head: string } | null>(null);
  const name = repo.full_name;

  const branches = useGithub<{ branches: Branch[] }>(githubPath("branches", { repo: name }), onDisconnected);
  const branchNames = (branches.data?.branches ?? []).map(b => b.name);
  const branch = chosenBranch || repo.default_branch;
  // The API sends the first 100 branches, which may not include the one on screen.
  const branchOptions = branchNames.includes(branch) ? branchNames : [branch, ...branchNames];

  const history = useGithub<{ commits: CommitItem[] }>(
    githubPath("commits", { repo: name, branch, per_page: "50" }),
    onDisconnected
  );
  const commits = history.data?.commits ?? [];

  // Until two commits are picked, Changes shows what the newest commit did.
  const base = range?.base ?? (commits[0] ? parentOf(commits[0], commits) : "");
  const head = range?.head ?? commits[0]?.sha ?? "";
  const compare = useGithub<CompareData>(
    view === "changes" && base && head ? githubPath("compare", { repo: name, base, head }) : null,
    onDisconnected
  );
  const headCommit = commits.find(c => c.sha === head);
  const singleCommit = headCommit && parentOf(headCommit, commits) === base ? headCommit : undefined;

  const contents = useGithub<{ contents: ContentItem[] }>(
    view === "code" ? githubPath("contents", { repo: name, branch, ...(path && { path }) }) : null,
    onDisconnected
  );

  const repoUrl = /^https:\/\//.test(repo.html_url) ? repo.html_url : `https://github.com/${name}`;
  const encodePath = (value: string) => value.split("/").map(encodeURIComponent).join("/");

  const openCommit = (commit: CommitItem) => {
    setRange({ base: parentOf(commit, commits), head: commit.sha });
    setView("changes");
  };

  const commitOptions = (selected: string) => {
    const options = commits.map(c => ({ value: c.sha, label: `${c.short_sha}  ${c.title || c.message}` }));
    // The parent of the oldest loaded commit isn't in the list itself.
    return selected && !commits.some(c => c.sha === selected)
      ? [...options, { value: selected, label: selected.slice(0, 7) }]
      : options;
  };

  const commitPill = (sha: string) => (
    <>
      <GitCommitHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
      <code>{sha.slice(0, 7)}</code>
    </>
  );

  const renderCommits = () => {
    if (history.isLoading) return <SkeletonTable />;
    if (history.error) return <Failed message={history.error} onRetry={history.retry} />;
    return <CommitList commits={commits} search={search} onOpen={openCommit} />;
  };

  const renderChanges = () => {
    if (history.isLoading || compare.isLoading) return <SkeletonDiff />;
    if (history.error) return <Failed message={history.error} onRetry={history.retry} />;
    if (compare.error) return <Failed message={compare.error} onRetry={compare.retry} />;
    if (compare.data) return <Changes key={`${base}-${head}`} data={compare.data} commit={singleCommit} />;
    if (headCommit) {
      return (
        <Empty title="Nothing to compare with">
          This is the first commit in the repository.
          <a className="tm-tool-btn" href={`${repoUrl}/commit/${headCommit.sha}`} target="_blank" rel="noreferrer">
            View it on GitHub
          </a>
        </Empty>
      );
    }
    return <Empty title="No commits yet">Push to this branch to see changes here.</Empty>;
  };

  const renderCode = () => {
    const segments = path.split("/").filter(Boolean);
    return (
      <>
        {segments.length > 0 && (
          <nav className="gh-path" aria-label="Folder">
            {[repo.name, ...segments].map((segment, i) => {
              const target = segments.slice(0, i).join("/");
              return (
                <React.Fragment key={target}>
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {i === segments.length ? (
                    <strong aria-current="page">{segment}</strong>
                  ) : (
                    <button type="button" onClick={() => setPath(target)}>
                      {segment}
                    </button>
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}
        {contents.isLoading ? (
          <SkeletonTable />
        ) : contents.error ? (
          <Failed message={contents.error} onRetry={contents.retry} />
        ) : (
          <CodeBrowser
            items={contents.data?.contents ?? []}
            path={path}
            fileUrl={file => `${repoUrl}/blob/${encodePath(branch)}/${encodePath(file)}`}
            onOpenFolder={setPath}
          />
        )}
      </>
    );
  };

  return (
    <>
      <div className="tm-topbar">
        <nav className="tm-breadcrumb" aria-label="Breadcrumb">
          <button type="button" className="gh-back" onClick={() => onSelectRepo(null)}>
            GitHub
          </button>
          <ChevronRight className="gh-chevron" size={14} aria-hidden="true" />
          <div className="tm-pills is-quiet">
            <PillSelect<number>
              label="Repository"
              searchPlaceholder="Search repositories…"
              menuWidth={300}
              options={repos.map(r => ({ value: r.id, label: r.name, media: <RepoBot repo={r} /> }))}
              value={repo.id}
              onChange={id => onSelectRepo(repos.find(r => r.id === id) ?? null)}
            />
          </div>
        </nav>
        <div className="tm-topbar__right">
          <div className="tm-pills">
            <PillSelect<string>
              label="Branch"
              searchPlaceholder="Search branches…"
              menuWidth={280}
              options={branchOptions.map(b => ({
                value: b,
                label: b,
                media: <GitBranch size={14} strokeWidth={1.75} aria-hidden="true" />,
              }))}
              value={branch}
              onChange={next => {
                setChosenBranch(next);
                setPath("");
                setRange(null);
              }}
            />
          </div>
          <a className="tm-tool-btn" href={repoUrl} target="_blank" rel="noreferrer">
            <ExternalLink strokeWidth={1.75} aria-hidden="true" />
            <span>Open on GitHub</span>
          </a>
        </div>
      </div>

      <div className="tm-toolbar">
        <div className="gh-views" role="group" aria-label="View">
          {VIEWS.map(({ key, label }) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
              {label}
            </button>
          ))}
        </div>
        <div className="tm-toolbar__filters">
          {view === "commits" && <SearchBox label="Search commits" value={search} onChange={setSearch} />}
          {view === "changes" && base && head && (
            <div className="tm-pills gh-range">
              <PillSelect<string>
                label="Compare from"
                trigger={commitPill(base)}
                searchPlaceholder="Search commits…"
                menuWidth={420}
                options={commitOptions(base)}
                value={base}
                onChange={next => setRange({ base: next, head })}
              />
              <ArrowRight size={13} strokeWidth={1.75} aria-label="to" />
              <PillSelect<string>
                label="Compare to"
                trigger={commitPill(head)}
                searchPlaceholder="Search commits…"
                menuWidth={420}
                options={commitOptions(head)}
                value={head}
                onChange={next => setRange({ base, head: next })}
              />
            </div>
          )}
        </div>
      </div>

      <div className="gh-scroll" key={`${view}-${path}`}>
        {view === "commits" && renderCommits()}
        {view === "changes" && renderChanges()}
        {view === "code" && renderCode()}
      </div>
    </>
  );
};

/* ─── Page ────────────────────────────────────────────────── */

const Github = () => {
  const dispatch = useDispatch();
  const { isConnected, username } = useSelector(githubSelector);
  const [hasChecked, setHasChecked] = useState(false);
  const [repoId, setRepoId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const onDisconnected = useCallback(() => {
    dispatch(setGithubStatus(false, null));
  }, [dispatch]);

  // The store may not know about a connection made elsewhere, so ask once.
  useEffect(() => {
    if (!BACKEND_URL || isConnected || hasChecked) return;
    setHasChecked(true);
    fetch(`${BACKEND_URL}/auth/me.php`, { credentials: "include" })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.github_connected === true) dispatch(setGithubStatus(true, data.github_username ?? null));
      })
      .catch(() => {});
  }, [isConnected, hasChecked, dispatch]);

  const list = useGithub<{ repos: Repo[] }>(BACKEND_URL && isConnected ? githubPath("repos") : null, onDisconnected);
  const repos = list.data?.repos ?? [];
  const repo = repos.find(r => r.id === repoId);

  if (!BACKEND_URL || !isConnected) {
    return (
      <div className="github-main-workspace tm-main gh-connect">
        <GitHubMark size={32} />
        <h1>{BACKEND_URL ? "Connect GitHub" : "GitHub isn’t set up"}</h1>
        {BACKEND_URL ? (
          <>
            <p>See commits and review changes next to your team’s tasks and chats.</p>
            <a className="tm-btn-primary" href={`${BACKEND_URL}/auth/github/index.php`}>
              Connect GitHub
            </a>
            <small>GitHub will ask you to approve access for DevFlow.</small>
          </>
        ) : (
          <p>
            Set <code>VITE_BACKEND_URL</code> in your <code>.env</code> file to turn it on.
          </p>
        )}
      </div>
    );
  }

  if (repo) {
    return (
      <div className="github-main-workspace tm-main">
        {/* Keyed, so another repository starts fresh. */}
        <Repository
          key={repo.id}
          repo={repo}
          repos={repos}
          onSelectRepo={next => setRepoId(next?.id ?? null)}
          onDisconnected={onDisconnected}
        />
      </div>
    );
  }

  const term = search.trim().toLowerCase();
  const shown = repos.filter(r => `${r.full_name} ${r.description}`.toLowerCase().includes(term));
  const owners = Array.from(new Set(shown.map(r => r.full_name.split("/")[0])));

  return (
    <div className="github-main-workspace tm-main">
      <div className="tm-topbar">
        <nav className="tm-breadcrumb" aria-label="Breadcrumb">
          <h1 className="tm-breadcrumb__item">GitHub</h1>
        </nav>
        {username && (
          <span className="gh-account">
            <GitHubMark size={14} />
            {username}
          </span>
        )}
      </div>
      <div className="tm-toolbar">
        <SearchBox label="Search repositories" value={search} onChange={setSearch} />
      </div>
      <div className="gh-scroll">
        {list.isLoading ? (
          <SkeletonTable isRepos />
        ) : list.error ? (
          <Failed message={list.error} onRetry={list.retry} />
        ) : shown.length === 0 ? (
          <Empty title={repos.length ? "No matching repositories" : "No repositories yet"}>
            {repos.length ? "Try another name." : "Repositories you can access on GitHub will show up here."}
          </Empty>
        ) : (
          owners.map(owner => {
            const rows = shown.filter(r => r.full_name.split("/")[0] === owner);
            return (
              <section key={owner}>
                <h2 className="gh-group">
                  {owner}
                  <span>{rows.length}</span>
                </h2>
                <ul>
                  {rows.map(r => (
                    <li key={r.id} className="gh-row gh-row--repo">
                      <button type="button" className="gh-row__main" onClick={() => setRepoId(r.id)}>
                        <RepoBot repo={r} />
                        <span className="gh-row__title is-name">{r.name}</span>
                        <span className="gh-row__desc">{r.description}</span>
                        <span className="gh-row__side gh-row__access">
                          {r.private && <Lock size={12} strokeWidth={1.75} aria-hidden="true" />}
                          {r.private ? "Private" : "Public"}
                        </span>
                        <span className="gh-row__side gh-row__branch">
                          <GitBranch size={13} strokeWidth={1.75} aria-hidden="true" />
                          <span>{r.default_branch}</span>
                        </span>
                        <ChevronRight className="gh-chevron" size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Github;
