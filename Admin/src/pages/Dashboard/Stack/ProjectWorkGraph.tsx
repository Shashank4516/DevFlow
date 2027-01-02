import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import GitHubMark from "../../../components/GitHubMark";
import { createSelector } from "reselect";

import config from "../../../config";
import { BOARD_CHANGED, BoardChange } from "../../../hooks/useLiveEvents";
import { getProjectReposConfig, type ProjectRepoLink } from "../../../api";
import { RepoLinksModal } from "./RepoLinksModal";

const BACKEND = (import.meta.env.VITE_BACKEND_URL as string) || config.API_URL;
const GITHUB_OAUTH = `${BACKEND.replace(/\/$/, "")}/auth/github/index.php`;

const githubSel = createSelector(
  (state: { Github?: { connected: boolean; username: string | null } }) => state.Github,
  (g) => ({ connected: g?.connected, username: g?.username })
);

type Props = { projectId: number | null };

type RepoBarData = {
  repos: ProjectRepoLink[];
  can_edit: boolean;
  github_connected: boolean;
};

const ProjectWorkGraph = ({ projectId }: Props) => {
  const { connected: reduxGitHub } = useSelector(githubSel);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<RepoBarData | null>(null);

  const load = useCallback(async () => {
    if (projectId == null) {
      setData(null);
      return;
    }
    setErr(null);
    try {
      const w = await getProjectReposConfig(projectId);
      setData({
        repos: w.repos ?? [],
        can_edit: !!w.can_edit,
        github_connected: !!w.github_connected,
      });
    } catch (e) {
      setData(null);
      setErr("Couldn’t load repository links.");
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Live: an owner linked or unlinked a repo, or a GitHub push moved a task.
  useEffect(() => {
    const onChange = (e: Event) => {
      const c = (e as CustomEvent<BoardChange>).detail || {};
      if (c.projectId != null && c.projectId !== projectId) return;
      if (c.kind && c.kind !== "repos") return;
      void load();
    };
    window.addEventListener(BOARD_CHANGED, onChange);
    return () => window.removeEventListener(BOARD_CHANGED, onChange);
  }, [projectId, load]);

  const canEdit = data?.can_edit;
  const githubOk = data?.github_connected;
  const repos = data?.repos ?? [];
  const githubLinked = !!githubOk || !!reduxGitHub;

  const [modal, setModal] = useState(false);
  if (projectId == null) {
    return null;
  }

  return (
    <div className="tm-repos">
      {err ? (
        <button type="button" className="tm-tool-btn is-quiet" onClick={() => void load()}>
          <GitHubMark />
          <span>{err} Try again</span>
        </button>
      ) : data && !githubOk ? (
        <a className="tm-tool-btn is-quiet" href={GITHUB_OAUTH}>
          <GitHubMark />
          <span>Connect GitHub</span>
        </a>
      ) : repos.length > 0 ? (
        <button
          type="button"
          className="tm-tool-btn is-quiet"
          title={repos.map(r => r.repo_full_name).join("\n")}
          disabled={!canEdit}
          onClick={() => setModal(true)}
        >
          <GitHubMark />
          <span>{repos[0].repo_full_name}</span>
          {repos.length > 1 && <span className="tm-repos__more">+{repos.length - 1}</span>}
        </button>
      ) : data && canEdit ? (
        <button type="button" className="tm-tool-btn is-quiet" onClick={() => setModal(true)}>
          <GitHubMark />
          <span>Link a repository</span>
        </button>
      ) : null}

      <RepoLinksModal
        isOpen={modal}
        onClose={() => setModal(false)}
        projectId={projectId}
        repos={repos}
        isGithubLinked={githubLinked}
        backend={BACKEND.replace(/\/$/, "")}
        connectUrl={GITHUB_OAUTH}
        onSaved={saved => setData(prev => prev && { ...prev, repos: saved })}
      />
    </div>
  );
};

export default ProjectWorkGraph;
