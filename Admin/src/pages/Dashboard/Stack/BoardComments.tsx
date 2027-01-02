import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Users, X } from "lucide-react";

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
import { PillSelect } from "./PillSelect";
import { StatusIcon } from "./StatusIcon";
import { COMMENTS_CHANGED } from "./stackEvents";
import { CommentBox, CommentRow } from "./TaskComments";

/** Written for everyone, not about one task. */
const BOARD = "";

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
  /** How many comments a task has now. */
  onCountChange: (taskId: string, comments: number) => void;
  onClose: () => void;
}

/** One running conversation beside the board: write to everyone straight away, or about a task. */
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
  onCountChange,
  onClose,
}: BoardCommentsProps) => {
  /** What the next comment is about, and how often that was chosen: choosing it again also returns to the box. */
  const [target, setTarget] = useState({ taskId: BOARD, count: 0 });
  const writeAbout = (taskId: string) => setTarget(({ count }) => ({ taskId, count: count + 1 }));
  const listRef = useRef<HTMLDivElement>(null);
  const isAtEnd = useRef(true);

  const byId = useMemo(() => new Map(tasks.map(task => [task.id, task])), [tasks]);
  const shown = (comments ?? []).filter(c => c.task_id === null || byId.has(c.task_id));
  const names = people.map(p => p.name);
  const targetTask = byId.get(target.taskId);

  // Stays at the newest comment, unless you scrolled up to read: also when the box or the text changes height.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const stay = () => {
      if (isAtEnd.current) list.scrollTop = list.scrollHeight;
    };
    const observer = new ResizeObserver(stay);
    [list, ...Array.from(list.children)].forEach(element => observer.observe(element));
    stay();
    return () => observer.disconnect();
  }, [shown.length]);

  const send = async (text: string) => {
    try {
      await createTaskComment({
        project_id: projectId,
        ...(targetTask && { task_id: Number(targetTask.id) }),
        text,
      });
    } catch {
      showErrorNotification("Could not send the comment. Please try again.");
      return false;
    }
    isAtEnd.current = true;
    if (targetTask) onCountChange(targetTask.id, targetTask.comments + 1);
    window.dispatchEvent(new Event(COMMENTS_CHANGED));
    return true;
  };

  const remove = async (comment: StackProjectComment) => {
    try {
      await deleteTaskComment({
        project_id: projectId,
        ...(comment.task_id && { task_id: Number(comment.task_id) }),
        comment_id: Number(comment.id),
      });
    } catch {
      showErrorNotification("Could not delete the comment. Please try again.");
      return;
    }
    const task = comment.task_id && byId.get(comment.task_id);
    if (task) onCountChange(task.id, Math.max(0, task.comments - 1));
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

      <div
        ref={listRef}
        className="tm-talk__list"
        onScroll={event => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          isAtEnd.current = scrollHeight - scrollTop - clientHeight < 40;
        }}
      >
        {!comments && !failed && <SkeletonLines label="Loading comments" rows={5} />}
        {!comments && failed && <p className="tm-talk__failed">Could not load the comments.</p>}
        {comments && !shown.length && (
          <div className="tm-talk__empty">
            <StatusIcon status="inprogress" size={32} />
            <b>No comments yet</b>
            <span>Write the first one below.</span>
          </div>
        )}
        <ul>
          {shown.map((comment, i) => {
            const task = comment.task_id ? byId.get(comment.task_id) : undefined;
            const previous = shown[i - 1];
            return (
              <CommentRow
                key={comment.id}
                comment={comment}
                previous={previous?.task_id === comment.task_id ? previous : undefined}
                people={people}
                names={names}
                canDelete={canDeleteAll || comment.author.user_id === myUserId}
                onDelete={() => void remove(comment)}
                onReply={task && (() => writeAbout(task.id))}
                about={
                  task && (
                    <button
                      type="button"
                      className="tm-talk__task"
                      title={`Open DF-${task.id}: ${task.title}`}
                      onClick={() => onOpenTask(task)}
                    >
                      <StatusIcon status={task.column_key} size={14} isStill />
                      <span>{task.title}</span>
                    </button>
                  )
                }
              />
            );
          })}
        </ul>
      </div>

      <div className="tm-talk__write">
        <div className="tm-talk__about">
          <PillSelect
            label="Write about"
            searchPlaceholder="Find a task…"
            menuWidth={300}
            value={targetTask ? targetTask.id : BOARD}
            options={[
              { value: BOARD, label: "Whole board", media: <Users size={14} aria-hidden /> },
              ...tasks.map(task => ({
                value: task.id,
                label: `DF-${task.id} ${task.title}`,
                media: <StatusIcon status={task.column_key} size={14} isStill />,
              })),
            ]}
            onChange={writeAbout}
          />
          {targetTask && (
            <button
              type="button"
              className="tm-talk__clear"
              aria-label="Write to the whole board"
              title="Write to the whole board"
              onClick={() => writeAbout(BOARD)}
            >
              <X size={14} aria-hidden />
            </button>
          )}
        </div>
        <CommentBox
          placeholder={targetTask ? "Comment on this task…" : "Write to everyone…"}
          focusOn={target.count}
          people={people.filter(p => p.id !== myUserId)}
          onSend={send}
        />
      </div>
    </aside>
  );
};
