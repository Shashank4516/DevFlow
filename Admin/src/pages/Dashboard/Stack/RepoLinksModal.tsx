import React, { useEffect, useState } from "react";
import { GitBranch, Plus, Search, X } from "lucide-react";

import { saveProjectReposConfig, type ProjectRepoLink } from "../../../api";
import GitHubMark from "../../../components/GitHubMark";
import { showErrorNotification } from "../../../helpers/notifications";
import { RepoBot } from "../Github/RepoBot";
import { BoardModal } from "./BoardModal";

type GhRepo = { full_name: string; default_branch: string; description?: string | null };
type Link = { name: string; branch: string };

interface RepoLinksModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  repos: ProjectRepoLink[];
  isGithubLinked: boolean;
  backend: string;
  connectUrl: string;
  onSaved: (repos: ProjectRepoLink[]) => void;
}

/** The server's limit. */
const MAX_REPOS = 20;
const OWNER_AND_NAME = /^[\w.-]+\/[\w.-]+$/;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** "owner/name" from what was typed, or from a pasted GitHub link. */
const readRepoName = (text: string) => {
  const name = text
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "")
    .replace(/\.git$|\/+$/, "");
  const [owner, repo] = name.split("/");
  const full = `${owner}/${repo ?? ""}`;
  return OWNER_AND_NAME.test(full) && !full.includes("..") ? full : null;
};

const Bot = ({ name, description }: { name: string; description?: string | null }) => (
  <RepoBot repo={{ name: name.split("/")[1] ?? name, description: description ?? "" }} />
);

/** Which repositories move this project's cards. Nothing changes until Save. */
export const RepoLinksModal = ({
  isOpen,
  onClose,
  projectId,
  repos,
  isGithubLinked,
  backend,
  connectUrl,
  onSaved,
}: RepoLinksModalProps) => {
  const [links, setLinks] = useState<Link[]>([]);
  const [mine, setMine] = useState<GhRepo[] | null>(null);
  const [query, setQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    // A copy from when the window opened: a live update must not undo what is being edited.
    setLinks(repos.map(r => ({ name: r.repo_full_name, branch: r.default_branch })));
    setQuery("");
    if (!isGithubLinked) {
      setMine([]);
      return undefined;
    }
    let isCurrent = true;
    fetch(`${backend}/api/github/repos.php`, { credentials: "include" })
      .then(r => r.json())
      .then(j => isCurrent && setMine(Array.isArray(j.repos) ? j.repos : []))
      .catch(() => isCurrent && setMine([]));
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const isLinked = (name: string) => links.some(link => same(link.name, name));
  const describe = (name: string) => mine?.find(r => same(r.full_name, name))?.description;

  const typed = readRepoName(query);
  const term = (typed ?? query.trim()).toLowerCase();
  const found = (mine ?? []).filter(r => !isLinked(r.full_name) && r.full_name.toLowerCase().includes(term));
  // Any other repository can be linked by its full name.
  const other = typed && !isLinked(typed) && !found.some(r => same(r.full_name, typed)) ? typed : null;
  const isFull = links.length >= MAX_REPOS;

  const add = (name: string, branch = "main") => {
    if (isFull || isLinked(name)) return;
    setLinks(list => [...list, { name, branch }]);
    setQuery("");
  };

  const isChanged =
    links.length !== repos.length ||
    links.some((link, i) => link.name !== repos[i].repo_full_name || link.branch.trim() !== repos[i].default_branch);

  const save = async () => {
    setIsSaving(true);
    try {
      const saved = await saveProjectReposConfig({
        project_id: projectId,
        repos: links.map(link => ({ repo_full_name: link.name, default_branch: link.branch.trim() || "main" })),
      });
      onSaved(saved.repos || []);
      onClose();
    } catch {
      showErrorNotification("Could not save the repositories. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  let hint: string | null = null;
  if (isFull) hint = `A project can have up to ${MAX_REPOS} repositories.`;
  else if (mine == null) hint = "Loading your repositories…";
  else if (typed && isLinked(typed)) hint = "Already linked.";
  else if (!found.length && !other) {
    hint = query.trim()
      ? "No match. To link any other repository, type its owner/name."
      : isGithubLinked
        ? "All your repositories are linked. To link another, type its owner/name."
        : "Type a repository's owner/name to link it.";
  }

  return (
    <BoardModal
      isOpen={isOpen}
      onClose={onClose}
      title="Repositories"
      subtitle="Put a task's ID, like DF-12, in a commit message or PR title and its card moves by itself."
      submitLabel="Save"
      canSubmit={isChanged}
      isBusy={isSaving}
      onSubmit={save}
      className="tm-links"
    >
      {links.length > 0 && (
        <ul className="tm-links__list" aria-label="Linked repositories">
          {links.map(({ name, branch }, index) => (
            <li key={name} className="tm-links__row">
              <Bot name={name} description={describe(name)} />
              <span className="tm-links__name" title={name}>
                {name}
              </span>
              <label className="tm-links__branch" title="Branch">
                <GitBranch size={14} aria-hidden />
                <input
                  type="text"
                  aria-label={`Branch of ${name}`}
                  placeholder="main"
                  autoComplete="off"
                  spellCheck={false}
                  value={branch}
                  onChange={e =>
                    setLinks(list => list.map((link, i) => (i === index ? { ...link, branch: e.target.value } : link)))
                  }
                />
              </label>
              <button
                type="button"
                className="om-head-btn"
                aria-label={`Unlink ${name}`}
                title="Unlink"
                onClick={() => setLinks(list => list.filter((_, i) => i !== index))}
              >
                <X size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="tm-modal__label-row">
        <span className="tm-modal__label">Add a repository</span>
        {!isGithubLinked && (
          <a className="tm-links__connect" href={connectUrl}>
            <GitHubMark size={14} />
            Connect GitHub
          </a>
        )}
      </div>
      <div className="tm-modal__command">
        <div className="tm-modal__search tm-links__search">
          <Search size={14} aria-hidden />
          <input
            type="text"
            placeholder={isGithubLinked ? "Search, or type owner/name" : "owner/name"}
            aria-label="Search your repositories, or type owner/name"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key !== "Enter") return;
              // Adds the repository instead of saving the window.
              e.preventDefault();
              if (other) add(other);
              else if (term && found.length) add(found[0].full_name, found[0].default_branch);
            }}
          />
        </div>
        <ul className="tm-modal__people">
          {!isFull &&
            found.map(r => (
              <li key={r.full_name}>
                <button type="button" className="tm-links__add" onClick={() => add(r.full_name, r.default_branch)}>
                  <Bot name={r.full_name} description={r.description} />
                  <span className="tm-links__name">{r.full_name}</span>
                  <Plus size={16} aria-hidden />
                </button>
              </li>
            ))}
          {!isFull && other && (
            <li>
              <button type="button" className="tm-links__add" onClick={() => add(other)}>
                <Bot name={other} />
                <span className="tm-links__name">{other}</span>
                <Plus size={16} aria-hidden />
              </button>
            </li>
          )}
          {hint && <li className="tm-modal__empty">{hint}</li>}
        </ul>
      </div>
    </BoardModal>
  );
};
