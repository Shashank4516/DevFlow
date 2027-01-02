import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, X } from "lucide-react";

import {
  createTaskComment,
  deleteTaskComment,
  getProjectComments,
  type StackBoardTask,
  type StackProjectComment,
} from "../../../api";
import { SkeletonLines } from "../../../components/Skeleton";
import { showErrorNotification } from "../../../helpers/notifications";
import { BOARD_CHANGED, type BoardChange } from "../../../hooks/useLiveEvents";
import type { PickerPerson } from "./BoardModal";
import { StatusIcon } from "./StatusIcon";
import { COMMENTS_CHANGED } from "./stackEvents";
import { CommentBox, CommentRow } from "./TaskComments";

/** How many of a task's comments show before "Show earlier". */
const SHOWN = 2;

const seenKey = (projectId: number) => `devflow-comments-seen-${projectId}`;
const readSeen = (projectId: number): number | null => {
  try {
    const saved = localStorage.getItem(seenKey(projectId));
    return saved === null ? null : Number(saved) || 0;
  } catch {
    return null;
  }
};
const saveSeen = (projectId: number, id: number) => {
  try {
    localStorage.setItem(seenKey(projectId), String(id));
  } catch {
    // Storage is off: new comments are just not counted.
  }
};

/** Every comment in the project, kept up to date, and how many arrived since the sidebar was last open. */
export const useProjectComments = (projectId: number | null, myUserId: number | null, isOpen: boolean) => {
  const [comments, setComments] = useState<StackProjectComment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<number | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (projectId == null) return;
    latest.current += 1;
    const request = latest.current;
    try {
      const res = await getProjectComments(projectId);
      if (request !== latest.current) return;
      setComments(res.comments);
      setFailed(false);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [projectId]);

  useEffect(() => {
    setComments(null);
    setFailed(false);
    setSeen(projectId == null ? null : readSeen(projectId));
    void load();
    let timer = 0;
    const onBoardChanged = (event: Event) => {
      const change = (event as CustomEvent<BoardChange>).detail || {};
      if (change.projectId != null && change.projectId !== projectId) return;
      // A burst of changes reloads once.
      window.clearTimeout(timer);
      timer = window.setTimeout(load, 250);
    };
    window.addEventListener(BOARD_CHANGED, onBoardChanged);
    window.addEventListener(COMMENTS_CHANGED, load);
    return () => {
      latest.current += 1;
      window.clearTimeout(timer);
      window.removeEventListener(BOARD_CHANGED, onBoardChanged);
      window.removeEventListener(COMMENTS_CHANGED, load);
    };
  }, [load, projectId]);

  const newest = (comments ?? []).reduce((max, c) => Math.max(max, Number(c.id)), 0);
  // Everything in view counts as seen, and so does all there was the first time.
  useEffect(() => {
    if (projectId == null || !comments || (!isOpen && seen !== null) || (seen ?? -1) >= newest) return;
    saveSeen(projectId, newest);
    setSeen(newest);
  }, [projectId, comments, isOpen, seen, newest]);

  const newCount =
    isOpen || seen === null
      ? 0
      : (comments ?? []).filter(c => Number(c.id) > seen && c.author.user_id !== myUserId).length;

  return { comments, failed, newCount };
};

interface BoardCommentsProps {
  projectId: number;
  comments: StackProjectComment[] | null;
  failed: boolean;
  tasks: StackBoardTask[];
  people: PickerPerson[];
  myUserId: number | null;
  canDeleteAll: boolean;
  /** Phones: covers the board, with a way back. */
  isFullScreen?: boolean;
  onOpenTask: (task: StackBoardTask) => void;
  onClose: () => void;
}

/** The conversations of all tasks beside the board, latest first, so no task has to be opened to read or answer them. */
export const BoardComments = ({
  projectId,
  comments,
  failed,
  tasks,
  people,
  myUserId,
  canDeleteAll,
  isFullScreen,
  onOpenTask,
  onClose,
}: BoardCommentsProps) => {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const threads = useMemo(() => {
    const byTask = new Map<string, StackProjectComment[]>();
    (comments ?? []).forEach(comment => {
      // Moved to the end: the task someone wrote on last comes first below.
      const thread = byTask.get(comment.task_id) ?? [];
      byTask.delete(comment.task_id);
      byTask.set(comment.task_id, [...thread, comment]);
    });
    return Array.from(byTask, ([taskId, list]) => ({ task: tasks.find(t => t.id === taskId), list }))
      .filter((thread): thread is { task: StackBoardTask; list: StackProjectComment[] } => !!thread.task)
      .reverse();
  }, [comments, tasks]);

  const names = people.map(p => p.name);
  const replyTask = tasks.find(t => t.id === replyTo);

  const send = async (taskId: string, text: string) => {
    try {
      await createTaskComment({ project_id: projectId, task_id: Number(taskId), text });
    } catch {
      showErrorNotification("Could not send the comment. Please try again.");
      return false;
    }
    window.dispatchEvent(new Event(COMMENTS_CHANGED));
    setReplyTo(null);
    return true;
  };

  const remove = async (comment: StackProjectComment) => {
    try {
      await deleteTaskComment({
        project_id: projectId,
        task_id: Number(comment.task_id),
        comment_id: Number(comment.id),
      });
    } catch {
      showErrorNotification("Could not delete the comment. Please try again.");
    }
    window.dispatchEvent(new Event(COMMENTS_CHANGED));
  };

  return (
    <aside className={isFullScreen ? "tm-talk is-full tm-pills" : "tm-talk tm-pills"} aria-label="Comments">
      <header className="tm-talk__head">
        {isFullScreen && (
          <button type="button" className="om-head-btn" aria-label="Back to the board" onClick={onClose}>
            <ChevronLeft size={20} aria-hidden />
          </button>
        )}
        <h2>Comments</h2>
        {!isFullScreen && (
          <button type="button" className="om-head-btn" aria-label="Close comments" title="Close" onClick={onClose}>
            <X size={16} aria-hidden />
          </button>
        )}
      </header>

      <div className="tm-talk__list">
        {!comments && !failed && <SkeletonLines label="Loading comments" rows={5} />}
        {!comments && failed && <p className="tm-talk__failed">Could not load the comments.</p>}
        {comments && !threads.length && (
          <div className="tm-talk__empty">
            <StatusIcon status="inprogress" size={32} />
            <b>No comments yet</b>
            <span>Open a task to start a conversation.</span>
          </div>
        )}
        {threads.map(({ task, list }) => {
          const isExpanded = expanded.includes(task.id);
          const shown = isExpanded ? list : list.slice(-SHOWN);
          const hidden = list.length - shown.length;
          return (
            <section
              key={task.id}
              className={replyTo === task.id ? "tm-talk__thread is-active" : "tm-talk__thread"}
              aria-label={task.title}
            >
              <button
                type="button"
                className="tm-talk__task"
                title={`Open DF-${task.id}`}
                onClick={() => onOpenTask(task)}
              >
                <StatusIcon status={task.column_key} size={16} isStill />
                <span>{task.title}</span>
                <small>DF-{task.id}</small>
              </button>
              {hidden > 0 && (
                <button
                  type="button"
                  className="tm-talk__link"
                  onClick={() => setExpanded(open => [...open, task.id])}
                >
                  Show {hidden} earlier
                </button>
              )}
              <ul>
                {shown.map((comment, i) => (
                  <CommentRow
                    key={comment.id}
                    comment={comment}
                    previous={shown[i - 1]}
                    people={people}
                    names={names}
                    canDelete={canDeleteAll || comment.author.user_id === myUserId}
                    onDelete={() => void remove(comment)}
                  />
                ))}
              </ul>
              <button
                type="button"
                className="tm-talk__link"
                aria-pressed={replyTo === task.id}
                onClick={() => setReplyTo(replyTo === task.id ? null : task.id)}
              >
                Reply
              </button>
            </section>
          );
        })}
      </div>

      {replyTask && (
        <div className="tm-talk__reply">
          <p>
            <span>
              Reply on <b>{replyTask.title}</b>
            </span>
            <button type="button" aria-label="Cancel reply" title="Cancel" onClick={() => setReplyTo(null)}>
              <X size={14} aria-hidden />
            </button>
          </p>
          <CommentBox
            key={replyTask.id}
            autoFocus
            people={people.filter(p => p.id !== myUserId)}
            onSend={text => send(replyTask.id, text)}
          />
        </div>
      )}
    </aside>
  );
};
