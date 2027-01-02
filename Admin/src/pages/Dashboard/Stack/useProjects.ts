import { useCallback, useEffect, useRef, useState } from "react";

import { createProject, listProjects, type StackProject } from "../../../api";
import { useRedux } from "../../../hooks";
import { BOARD_CHANGED, type BoardChange } from "../../../hooks/useLiveEvents";
import { setStackProjectId } from "../../../redux/layout/actions";

const hasBackend = !!import.meta.env.VITE_BACKEND_URL;

/** My projects, and which one is open. Used by the desktop sidebar and by the phone's Projects page. */
export const useProjects = () => {
  const { dispatch, useAppSelector } = useRedux();
  const projectId: number | null = useAppSelector((state: any) => state.Layout.stackProjectId);

  const [projects, setProjects] = useState<StackProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const selectAfterRefreshRef = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    if (!hasBackend) {
      setIsLoading(false);
      setError("Set VITE_BACKEND_URL in Admin/.env to load projects.");
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const res = await listProjects();
      setProjects(res.projects || []);
    } catch (e: any) {
      setError(typeof e === "string" ? e : "Could not load projects.");
      setProjects([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const select = useCallback((id: number | null) => dispatch(setStackProjectId(id)), [dispatch]);

  useEffect(() => {
    // Until the list is in, keep the open project: a notification may have just chosen it.
    if (isLoading) return;
    // A new project is selected once the refreshed list includes it. Selecting it any
    // sooner would make the check below jump back to the first project.
    if (selectAfterRefreshRef.current != null) {
      const id = selectAfterRefreshRef.current;
      if (projects.some(p => p.id === id)) {
        selectAfterRefreshRef.current = null;
        select(id);
      }
      return;
    }
    if (!projects.length) {
      select(null);
      return;
    }
    if (projectId == null || !projects.some(p => p.id === projectId)) select(projects[0].id);
  }, [projects, projectId, isLoading, select]);

  // Live: someone added you to a project you don't have in the list yet.
  useEffect(() => {
    const onChange = (event: Event) => {
      const change = (event as CustomEvent<BoardChange>).detail || {};
      if (change.projectId == null || !projects.some(p => p.id === change.projectId)) void refresh();
    };
    window.addEventListener(BOARD_CHANGED, onChange);
    return () => window.removeEventListener(BOARD_CHANGED, onChange);
  }, [projects, refresh]);

  /** Creates a project and opens it. */
  const create = useCallback(
    async (name: string) => {
      const res = await createProject(name);
      selectAfterRefreshRef.current = res.project.id;
      await refresh();
    },
    [refresh],
  );

  return { projects, projectId, isLoading, error, select, create };
};
