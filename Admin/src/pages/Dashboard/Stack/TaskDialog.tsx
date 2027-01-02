import React, { useEffect, useRef } from "react";
import classnames from "classnames";
import { Modal } from "reactstrap";

import type { StackTaskTodo } from "../../../api";
import { SkeletonLines } from "../../../components/Skeleton";
import { useIsMobile } from "../../../hooks";
import { PersonAvatar, type PickerPerson } from "./BoardModal";
import { LabelSelect } from "./LabelSelect";
import { PillSelect } from "./PillSelect";
import { ProgressRing, StatusIcon } from "./StatusIcon";
import { CommentBox, TaskTimeline, useTaskComments } from "./TaskComments";

interface TaskDialogProps<S extends string> {
  isOpen: boolean;
  onClose: () => void;
  projectId: number | null;
  projectName?: string;
  task: { id: string; title: string; description: string; badges: { label: string }[] } | null;
  statuses: { id: S; label: string }[];
  status: S;
  onStatusChange: (value: S) => void;
  people: PickerPerson[];
  assignee: number | "";
  onAssigneeChange: (value: number | "") => void;
  onLabelsChange: (value: string[]) => void;
  usedLabels: string[];
  todos: StackTaskTodo[];
  isLoading: boolean;
  onToggle: (todo: StackTaskTodo) => void;
  newTodo: string;
  onNewTodoChange: (value: string) => void;
  onAddTodo: () => void;
  myUserId: number | null;
  canDeleteAllComments: boolean;
  /** On phones the details and the comments take turns. */
  showsComments: boolean;
  onShowComments: (value: boolean) => void;
  onCommentCountChange: (taskId: string, count: number) => void;
}

/** One task: its details on the left and its comments and history in a panel beside them. Changes save as they are made. */
export const TaskDialog = <S extends string>({
  isOpen,
  onClose,
  projectId,
  projectName,
  task,
  statuses,
  status,
  onStatusChange,
  people,
  assignee,
  onAssigneeChange,
  onLabelsChange,
  usedLabels,
  todos,
  isLoading,
  onToggle,
  newTodo,
  onNewTodoChange,
  onAddTodo,
  myUserId,
  canDeleteAllComments,
  showsComments,
  onShowComments,
  onCommentCountChange,
}: TaskDialogProps<S>) => {
  const listRef = useRef<HTMLUListElement>(null);
  const justAdded = useRef(false);
  const isMobile = useIsMobile();
  const comments = useTaskComments(projectId, isOpen && task ? task.id : null, onCommentCountChange);
  const count = comments.comments?.length ?? 0;
  const done = todos.filter(t => t.is_done).length;

  // Keep a subtask you just added in view when the list is long enough to scroll.
  useEffect(() => {
    if (!justAdded.current) return;
    justAdded.current = false;
    listRef.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [todos.length]);

  return (
    <Modal
      isOpen={isOpen}
      toggle={onClose}
      centered
      scrollable
      labelledBy="tm-task-title"
      className="tm-modal tm-composer tm-task"
      contentClassName="tm-modal__card"
    >
      <button type="button" className="tm-modal__close" aria-label="Close" onClick={onClose}>
        <i className="bx bx-x" />
      </button>

      <header className="tm-task__head">
        <p className="tm-composer__crumbs">
          {projectName && (
            <>
              <span>{projectName}</span>
              <i className="bx bx-chevron-right" aria-hidden="true" />
            </>
          )}
          {task && `DF-${task.id}`}
        </p>
        <h2 className="tm-task__title" id="tm-task-title">
          {task?.title}
        </h2>
        {isMobile && (
          <div className="om-chats__tabs tm-task__tabs" role="group" aria-label="Show">
            <button type="button" aria-pressed={!showsComments} onClick={() => onShowComments(false)}>
              Details
            </button>
            <button type="button" aria-pressed={showsComments} onClick={() => onShowComments(true)}>
              Activity
              {count > 0 && <span>{count}</span>}
            </button>
          </div>
        )}
      </header>

      <div className="tm-task__scroll" hidden={isMobile && showsComments}>
        {task?.description && <p className="tm-task__desc">{task.description}</p>}

        <div className="tm-task__pills">
          <PillSelect
            label="Status"
            options={statuses.map(s => ({
              value: s.id,
              label: s.label,
              media: <StatusIcon status={s.id} />,
            }))}
            value={status}
            onChange={onStatusChange}
          />
          <PillSelect<number | "">
            label="Assignee"
            searchPlaceholder="Search people…"
            options={[
              { value: "", label: "Unassigned", media: <PersonAvatar /> },
              ...people.map((person, index) => ({
                value: person.id,
                label: person.name,
                media: <PersonAvatar name={person.name} image={person.image} index={index} />,
              })),
            ]}
            value={assignee}
            onChange={onAssigneeChange}
          />
          <LabelSelect value={task?.badges.map(b => b.label) ?? []} onChange={onLabelsChange} used={usedLabels} />
        </div>

        <div className="tm-task__section">
          <h3>Subtasks</h3>
          {todos.length > 0 && (
            <span role="status" aria-label={`${done} of ${todos.length} subtasks done`}>
              <ProgressRing done={done} total={todos.length} />
              {done}/{todos.length}
            </span>
          )}
        </div>

        {isLoading && todos.length === 0 ? (
          <SkeletonLines label="Loading subtasks" rows={2} />
        ) : (
          <ul ref={listRef}>
            {todos.map(t => (
              <li key={t.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={!!t.is_done}
                  className={classnames("tm-task__row", { "is-done": t.is_done })}
                  onClick={() => onToggle(t)}
                >
                  <span className="tm-task__box" aria-hidden="true">
                    <i className="bx bx-check" />
                  </span>
                  <span className="tm-task__text">{t.text}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="tm-task__add"
          onSubmit={event => {
            event.preventDefault();
            if (!newTodo.trim() || isLoading) return;
            justAdded.current = true;
            onAddTodo();
          }}
        >
          <label className="tm-task__row">
            <i className="bx bx-plus" aria-hidden="true" />
            <input
              type="text"
              placeholder="Add a subtask"
              aria-label="New subtask"
              autoComplete="off"
              maxLength={500}
              value={newTodo}
              onChange={event => onNewTodoChange(event.target.value)}
            />
            {newTodo.trim() && (
              <button type="submit" className="tm-task__submit" disabled={isLoading}>
                Add <kbd aria-hidden="true">↵</kbd>
              </button>
            )}
          </label>
        </form>
      </div>

      <aside className="tm-task__side" aria-label="Activity" hidden={isMobile && !showsComments}>
        {!isMobile && (
          <h3>
            Activity
            {count > 0 && <span>{count === 1 ? "1 comment" : `${count} comments`}</span>}
          </h3>
        )}
        <TaskTimeline
          comments={comments.comments}
          events={comments.events}
          failed={comments.failed}
          isShown={!isMobile || showsComments}
          people={people}
          myUserId={myUserId}
          canDeleteAll={canDeleteAllComments}
          onDelete={commentId => void comments.remove(commentId)}
        />
        {/* A new box for each task, so a half-written comment can't end up on another one. */}
        <CommentBox key={task?.id} people={people.filter(p => p.id !== myUserId)} onSend={comments.add} />
      </aside>
    </Modal>
  );
};
