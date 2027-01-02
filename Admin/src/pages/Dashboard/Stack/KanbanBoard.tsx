import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import classnames from "classnames";
import { MessageSquareText, UserPlus } from "lucide-react";
import { createSelector } from "reselect";

import { useRedux, useProfile, useIsMobile } from "../../../hooks";
import {
  createProjectTask,
  getProjectBoard,
  getProjectMembers,
  getSuggestedAssignee,
  moveProjectTask,
  updateProjectTask,
  getTaskTodos,
  createTaskTodo,
  toggleTaskTodo,
  type StackBoardTask,
  type StackMember,
  type StackTaskTodo,
  type TaskAssignee,
} from "../../../api";
import { showErrorNotification } from "../../../helpers/notifications";
import { Bone, SkeletonCards } from "../../../components/Skeleton";
import { BoardComments, useProjectComments } from "./BoardComments";
import { BoardModal, PersonAvatar, PersonPicker } from "./BoardModal";
import { InviteModal } from "./InviteModal";
import { NewTaskComposer } from "./NewTaskComposer";
import { PhoneBoard } from "./PhoneBoard";
import { ProgressRing, StatusIcon } from "./StatusIcon";
import { TaskDialog } from "./TaskDialog";
import { STACK_COUNTS_REFRESH, TASK_CHANGED, takeTaskToOpen } from "./stackEvents";
import { BOARD_CHANGED, BoardChange } from "../../../hooks/useLiveEvents";
import ProjectWorkGraph from "./ProjectWorkGraph";

/* ─── Types ───────────────────────────────────────────────── */
interface Badge {
  label: string;
}
interface Card {
  id: string;
  title: string;
  description: string;
  badges: Badge[];
  progress: { done: number; total: number };
  files: number;
  comments: number;
  assignee: TaskAssignee | null;
}
interface Column {
  id: ColumnKey;
  label: string;
  cards: Card[];
}

const COLUMN_ORDER = ["todo", "inprogress", "review", "complete"] as const;
type ColumnKey = (typeof COLUMN_ORDER)[number];

const COLUMN_LABELS: Record<ColumnKey, string> = {
  todo: "To Do",
  inprogress: "In Progress",
  review: "Review",
  complete: "Complete",
};

function taskToCard(t: StackBoardTask): Card {
  return {
    id: t.id,
    title: t.title,
    description: t.description || "",
    badges: t.badges ?? [],
    progress: {
      done: t.progress?.done ?? 0,
      total: t.progress?.total ?? 0,
    },
    files: t.files ?? 0,
    comments: t.comments ?? 0,
    assignee: t.assignee ?? null,
  };
}

function buildColumnsFromTasks(tasks: StackBoardTask[]): Column[] {
  return COLUMN_ORDER.map(id => ({
    id,
    label: COLUMN_LABELS[id],
    cards: tasks.filter(t => t.column_key === id).map(taskToCard),
  }));
}

/** Matches the title, the DF-12 id, labels and the assignee's name. */
function taskMatches(task: StackBoardTask, term: string): boolean {
  return [task.title, `DF-${task.id}`, task.assignee?.name, ...(task.badges ?? []).map(b => b.label)].some(
    text => (text || "").toLowerCase().includes(term)
  );
}

function findCardInColumns(
  columns: Column[],
  cardId: string
): { card: Card; col: Column } | null {
  for (const col of columns) {
    const card = col.cards.find(c => c.id === cardId);
    if (card) return { card, col };
  }
  return null;
}

function patchTaskProgress(
  tasks: StackBoardTask[],
  taskId: string,
  progress: { done: number; total: number }
): StackBoardTask[] {
  return tasks.map(t =>
    t.id === taskId
      ? { ...t, progress: { done: progress.done, total: progress.total } }
      : t
  );
}

/* ─── Avatar helpers ─────────────────────────────────────── */
const AVATAR_COLORS = ["#d4d4d4", "#bdbdbd", "#e5e5e5", "#a8a8a8"];

function userInitials(u: { firstName?: string; lastName?: string; displayName?: string; email?: string }): string {
  const fn = (u.firstName || "").trim();
  const ln = (u.lastName || "").trim();
  if (fn || ln) {
    return (fn.charAt(0) + ln.charAt(0)).toUpperCase() || fn.slice(0, 2).toUpperCase() || "?";
  }
  const dn = (u.displayName || "").trim();
  if (dn) {
    const parts = dn.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
    }
    return dn.slice(0, 2).toUpperCase();
  }
  const em = (u.email || "").trim();
  return em ? em.slice(0, 2).toUpperCase() : "?";
}

/* ─── Inline SVG atoms ───────────────────────────────────── */
const PlusIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden>
    <path
      d="M8 3V13M3 8H13"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
    <path
      d="M10.5 10.5L14 14"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
  </svg>
);

const ChevronRightSm = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
    <path
      d="M5 3l4 4-4 4"
      stroke="#9E9E9E"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/* ─── Kanban Card ─────────────────────────────────────────── */
const KanbanCard = ({
  card,
  status,
  onOpenAssign,
}: {
  card: Card;
  status: ColumnKey;
  onOpenAssign?: (card: Card) => void;
}) => {
  const { assignee, progress } = card;
  const assignLabel = assignee ? `Assigned to ${assignee.name}. Change` : "Assign someone";
  return (
    <div className="tm-card">
      <div className="tm-card__top">
        <span
          className="tm-card__id"
          title={`Put DF-${card.id} in a commit message or PR title to move this card automatically`}
        >
          DF-{card.id}
        </span>
        {onOpenAssign ? (
          <button
            type="button"
            className="tm-card__assignee"
            aria-label={assignLabel}
            title={assignLabel}
            onPointerDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation();
              onOpenAssign(card);
            }}
          >
            <PersonAvatar name={assignee?.name} image={assignee?.profileImage || undefined} />
          </button>
        ) : (
          <span className="tm-card__assignee">
            <PersonAvatar name={assignee?.name} image={assignee?.profileImage || undefined} />
          </span>
        )}
      </div>
      <h4 className="tm-card__title">
        <StatusIcon status={status} />
        <span>{card.title}</span>
      </h4>
      {(progress.total > 0 || card.badges.length > 0 || card.files > 0 || card.comments > 0) && (
        <div className="tm-card__chips">
          {progress.total > 0 && (
            <span className="tm-chip" title={`${progress.done} of ${progress.total} subtasks done`}>
              <ProgressRing done={progress.done} total={progress.total} />
              {progress.done}/{progress.total}
            </span>
          )}
          {card.badges.map(b => (
            <span key={b.label} className="tm-chip">
              {b.label}
            </span>
          ))}
          {(card.files > 0 || card.comments > 0) && (
            <span className="tm-card__stats">
              {card.files > 0 && (
                <span className="tm-card__stat" title={`${card.files} files`}>
                  <i className="bx bx-paperclip" aria-hidden />
                  {card.files}
                </span>
              )}
              {card.comments > 0 && (
                <span className="tm-card__stat" title={`${card.comments} comments`}>
                  <i className="bx bx-message-rounded" aria-hidden />
                  {card.comments}
                </span>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── Draggable card ──────────────────────────────────────── */
const DraggableKanbanCard = ({
  card,
  status,
  onOpen,
  onOpenAssign,
}: {
  card: Card;
  status: ColumnKey;
  onOpen: (card: Card) => void;
  onOpenAssign: (card: Card) => void;
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: card.id,
    data: { columnId: status },
  });
  return (
    <div
      ref={setNodeRef}
      className={classnames("tm-card-draggable", { "is-dragging": isDragging })}
      {...listeners}
      {...attributes}
      onClick={() => onOpen(card)}
      onKeyDown={e => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(card);
        }
      }}
    >
      <KanbanCard card={card} status={status} onOpenAssign={onOpenAssign} />
    </div>
  );
};

/** On phones a card is only tapped: dragging would get in the way of scrolling. */
const TapCard = ({ card, status, onOpen }: { card: Card; status: ColumnKey; onOpen: (card: Card) => void }) => (
  <div
    className="tm-card-tap"
    role="button"
    tabIndex={0}
    onClick={() => onOpen(card)}
    onKeyDown={e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onOpen(card);
      }
    }}
  >
    <KanbanCard card={card} status={status} />
  </div>
);

/** Uneven columns, like a real board. */
const SKELETON_CARDS: Record<ColumnKey, number> = { todo: 3, inprogress: 2, review: 2, complete: 1 };

/* ─── Kanban Column ───────────────────────────────────────── */
const KanbanColumn = ({
  col,
  isLoading,
  emptyText,
  onOpen,
  onOpenAssign,
  onAddTask,
}: {
  col: Column;
  isLoading: boolean;
  emptyText: string;
  onOpen: (card: Card) => void;
  onOpenAssign: (card: Card) => void;
  onAddTask: (columnId: ColumnKey) => void;
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  return (
    <section
      ref={setNodeRef}
      className={classnames("tm-column", { "is-over": isOver })}
      aria-label={col.label}
    >
      <header className="tm-column__header">
        <StatusIcon status={col.id} />
        <h3 className="tm-column__label">{col.label}</h3>
        <span className="tm-column__count">{isLoading ? "" : col.cards.length}</span>
        <button
          type="button"
          className="tm-column__add-btn"
          aria-label={`Add task to ${col.label}`}
          title={`Add task to ${col.label}`}
          onClick={() => onAddTask(col.id)}
        >
          <PlusIcon size={14} />
        </button>
      </header>
      <div className="tm-column__cards" aria-busy={isLoading}>
        {isLoading ? (
          <SkeletonCards count={SKELETON_CARDS[col.id]} />
        ) : col.cards.length === 0 ? (
          <p className="tm-column__empty">{emptyText}</p>
        ) : (
          col.cards.map(card => (
            <DraggableKanbanCard
              key={card.id}
              card={card}
              status={col.id}
              onOpen={onOpen}
              onOpenAssign={onOpenAssign}
            />
          ))
        )}
      </div>
    </section>
  );
};

/** Whether the comments show beside the board: as you left it, and at first where there is plenty of room. */
const TALK_KEY = "devflow-board-comments";
const startsWithComments = () => {
  try {
    const saved = localStorage.getItem(TALK_KEY);
    if (saved !== null) return saved === "open";
  } catch {
    // Storage is off.
  }
  return window.innerWidth >= 1440;
};

/* ─── Main KanbanBoard ────────────────────────────────────── */
interface KanbanBoardProps {
  /** Desktop: the open project's name, as a menu of projects. */
  picker?: React.ReactNode;
}

const KanbanBoard = ({ picker }: KanbanBoardProps) => {
  const { useAppSelector } = useRedux();
  const { userProfile } = useProfile();
  const isMobile = useIsMobile();

  const layoutSel = createSelector(
    (state: any) => state.Layout,
    (l: any) => ({ stackProjectId: l.stackProjectId as number | null })
  );
  const { stackProjectId } = useAppSelector(layoutSel);

  const [boardTasks, setBoardTasks] = useState<StackBoardTask[]>([]);
  const [filterMyTasks, setFilterMyTasks] = useState(false);
  const [search, setSearch] = useState("");
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [boardLoading, setBoardLoading] = useState(false);
  const [members, setMembers] = useState<StackMember[]>([]);
  const [taskModal, setTaskModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState<number | "">("");
  const [newTaskColumn, setNewTaskColumn] = useState<ColumnKey>("todo");
  const [newTaskLabels, setNewTaskLabels] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<{ userId: number; reason: string } | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [inviteModal, setInviteModal] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [assignCard, setAssignCard] = useState<Card | null>(null);
  const [assignSelect, setAssignSelect] = useState<number | "">("");
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(null);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [checklistCard, setChecklistCard] = useState<Card | null>(null);
  const [showsComments, setShowsComments] = useState(false);
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [todos, setTodos] = useState<StackTaskTodo[]>([]);
  const [newTodoText, setNewTodoText] = useState("");
  const [completeConfirmOpen, setCompleteConfirmOpen] = useState(false);
  const [completeConfirmPending, setCompleteConfirmPending] = useState<{
    cardId: string;
  } | null>(null);

  const hasBackend = !!import.meta.env.VITE_BACKEND_URL;

  const myUserId = useMemo(() => {
    const raw = userProfile?.id ?? (userProfile as { uid?: string | number })?.uid;
    if (raw === undefined || raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }, [userProfile]);

  // On phones the comments cover the board, so they never start open there.
  const [showsTalk, setShowsTalk] = useState(startsWithComments);
  const [showsPhoneTalk, setShowsPhoneTalk] = useState(false);
  const isTalkOpen = isMobile ? showsPhoneTalk : showsTalk;
  const talk = useProjectComments(hasBackend ? stackProjectId : null, myUserId, isTalkOpen);
  const toggleTalk = () => {
    if (isMobile) {
      setShowsPhoneTalk(!showsPhoneTalk);
      return;
    }
    setShowsTalk(!showsTalk);
    try {
      localStorage.setItem(TALK_KEY, showsTalk ? "closed" : "open");
    } catch {
      // Storage is off: it opens the usual way next time.
    }
  };

  const searchTerm = search.trim().toLowerCase();
  const onlyMine = filterMyTasks && myUserId != null;
  const columns = useMemo(
    () =>
      buildColumnsFromTasks(
        boardTasks.filter(
          t =>
            (!onlyMine || Number(t.assignee?.user_id) === myUserId) &&
            (!searchTerm || taskMatches(t, searchTerm))
        )
      ),
    [boardTasks, onlyMine, myUserId, searchTerm]
  );

  /** `silent` reloads in place (live updates): no spinner, and a failed reload keeps the board. */
  const loadBoard = useCallback(async ({ silent = false }: { silent?: boolean } = {}) => {
    if (stackProjectId == null || !hasBackend) {
      setBoardTasks([]);
      setProjectName("");
      return;
    }
    if (!silent) setBoardLoading(true);
    try {
      const [board, mem] = await Promise.all([
        getProjectBoard(stackProjectId),
        getProjectMembers(stackProjectId),
      ]);
      setProjectName(board.project.name);
      setBoardTasks(board.tasks || []);
      setLoadedProjectId(stackProjectId);
      setMembers(mem.members || []);
    } catch {
      if (!silent) {
        setBoardTasks([]);
        setProjectName("");
      }
    } finally {
      if (!silent) setBoardLoading(false);
    }
  }, [stackProjectId, hasBackend]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  /* Live updates: another member (or a GitHub push) changed this board. */
  const dragActiveRef = useRef(false);
  const liveReloadPendingRef = useRef(false);
  const openChecklistRef = useRef<Card | null>(null);
  openChecklistRef.current = checklistOpen ? checklistCard : null;

  const reloadLive = useCallback(
    (taskId?: number | null) => {
      void loadBoard({ silent: true });
      // The sidebar counts and the team list listen for this too.
      window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
      const open = openChecklistRef.current;
      if (stackProjectId == null || !open) return;
      if (taskId != null && String(taskId) !== open.id) return;
      getTaskTodos({ project_id: stackProjectId, task_id: parseInt(open.id, 10) })
        .then(res => {
          if (openChecklistRef.current?.id === open.id) setTodos(res.todos || []);
        })
        .catch(() => {});
    },
    [loadBoard, stackProjectId]
  );

  // Never pull the board out from under a card being dragged: reload once it is dropped.
  useEffect(() => {
    dragActiveRef.current = activeDragId != null;
    if (activeDragId == null && liveReloadPendingRef.current) {
      liveReloadPendingRef.current = false;
      reloadLive();
    }
  }, [activeDragId, reloadLive]);

  useEffect(() => {
    if (stackProjectId == null) return undefined;
    let timer: number | undefined;
    let taskIds = new Set<number | null>();
    const onBoardChanged = (event: Event) => {
      const change = (event as CustomEvent<BoardChange>).detail || {};
      if (change.projectId != null && change.projectId !== stackProjectId) return;
      taskIds.add(change.taskId ?? null);
      // Several changes in quick succession (a GitHub push, a burst of ticks) reload once.
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const only = taskIds.size === 1 ? Array.from(taskIds)[0] : null;
        taskIds = new Set();
        if (dragActiveRef.current) {
          liveReloadPendingRef.current = true;
          return;
        }
        reloadLive(only);
      }, 250);
    };
    window.addEventListener(BOARD_CHANGED, onBoardChanged);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(BOARD_CHANGED, onBoardChanged);
    };
  }, [stackProjectId, reloadLive]);

  useEffect(() => {
    if (stackProjectId == null) return undefined;
    const onTeamChange = () => {
      getProjectMembers(stackProjectId)
        .then(res => setMembers(res.members || []))
        .catch(() => {});
    };
    window.addEventListener(STACK_COUNTS_REFRESH, onTeamChange);
    return () => window.removeEventListener(STACK_COUNTS_REFRESH, onTeamChange);
  }, [stackProjectId]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const activeDragPayload = useMemo(() => {
    if (!activeDragId) return null;
    return findCardInColumns(columns, activeDragId);
  }, [activeDragId, columns]);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const performMoveToColumn = useCallback(
    async (cardId: string, targetColumnKey: string) => {
      if (stackProjectId == null || !hasBackend) return;
      const prevTasks = boardTasks;
      setBoardTasks(p =>
        p.map(t =>
          t.id === cardId ? { ...t, column_key: targetColumnKey } : t
        )
      );
      try {
        await moveProjectTask({
          project_id: stackProjectId,
          task_id: parseInt(cardId, 10),
          column_key: targetColumnKey,
        });
        window.dispatchEvent(new Event(TASK_CHANGED));
        window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
      } catch {
        setBoardTasks(prevTasks);
        showErrorNotification("Could not move the task. Please try again.");
      }
    },
    [stackProjectId, hasBackend, boardTasks]
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || stackProjectId == null || !hasBackend) return;
    const cardId = String(active.id);
    const overId = String(over.id);
    const source = findCardInColumns(columns, cardId);
    if (!source) return;
    const targetCol =
      columns.find(c => c.id === overId) ??
      findCardInColumns(columns, overId)?.col;
    if (!targetCol) return;
    if (source.col.id === targetCol.id) return;

    if (targetCol.id === "complete") {
      try {
        const todosRes = await getTaskTodos({
          project_id: stackProjectId,
          task_id: parseInt(cardId, 10),
        });
        setBoardTasks(prev =>
          patchTaskProgress(prev, cardId, {
            done: todosRes.progress?.done ?? 0,
            total: todosRes.progress?.total ?? 0,
          })
        );
        const list = todosRes.todos || [];
        const incomplete = list.filter(t => !t.is_done).length;
        if (list.length > 0 && incomplete > 0) {
          setCompleteConfirmPending({ cardId });
          setCompleteConfirmOpen(true);
          return;
        }
      } catch {
        /* If checklist fails to load, allow moving without prompting. */
      }
    }

    await performMoveToColumn(cardId, targetCol.id);
  };

  const handleDragCancel = () => {
    setActiveDragId(null);
  };

  const onOpenChecklist = useCallback(
    async (card: Card, openComments = false) => {
      if (!stackProjectId || !hasBackend) return;
      setShowsComments(openComments);
      setChecklistCard(card);
      setChecklistOpen(true);
      setChecklistLoading(true);
      setTodos([]);
      setNewTodoText("");
      try {
        const res = await getTaskTodos({
          project_id: stackProjectId,
          task_id: parseInt(card.id, 10),
        });
        setTodos(res.todos || []);
        setBoardTasks(prev =>
          patchTaskProgress(prev, card.id, {
            done: res.progress?.done ?? 0,
            total: res.progress?.total ?? 0,
          })
        );
      } catch {
        showErrorNotification("Could not load the subtasks. Please try again.");
      } finally {
        setChecklistLoading(false);
      }
    },
    [stackProjectId, hasBackend]
  );

  // Arriving from a notification: open its task once this project's board has loaded.
  useEffect(() => {
    if (stackProjectId == null || loadedProjectId !== stackProjectId) return;
    const request = takeTaskToOpen(stackProjectId);
    if (request?.taskId === null) {
      setShowsTalk(true);
      setShowsPhoneTalk(true);
      return;
    }
    const task = request && boardTasks.find(t => t.id === request.taskId);
    if (task) void onOpenChecklist(taskToCard(task), request.showComments);
  }, [stackProjectId, loadedProjectId, boardTasks, onOpenChecklist]);

  const handleAddTodo = useCallback(
    async () => {
      if (!stackProjectId || !checklistCard) return;
      const text = newTodoText.trim();
      if (!text) return;
      setChecklistLoading(true);
      try {
        const res = await createTaskTodo({
          project_id: stackProjectId,
          task_id: parseInt(checklistCard.id, 10),
          text,
        });
        if (res.todo) {
          setTodos(prev => [...prev, res.todo]);
        }
        setNewTodoText("");
        setBoardTasks(prev =>
          patchTaskProgress(prev, checklistCard.id, {
            done: res.progress?.done ?? 0,
            total: res.progress?.total ?? 0,
          })
        );
        window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
      } catch {
        showErrorNotification("Could not add the subtask. Please try again.");
      } finally {
        setChecklistLoading(false);
      }
    },
    [stackProjectId, checklistCard, newTodoText]
  );

  const handleToggleTodo = useCallback(
    async (todo: StackTaskTodo) => {
      if (!stackProjectId || !checklistCard) return;
      const next = !todo.is_done;
      setTodos(prev =>
        prev.map(t => (t.id === todo.id ? { ...t, is_done: next } : t))
      );
      try {
        const res = await toggleTaskTodo({
          project_id: stackProjectId,
          task_id: parseInt(checklistCard.id, 10),
          todo_id: parseInt(todo.id, 10),
          is_done: next,
        });
        window.dispatchEvent(new Event(TASK_CHANGED));
        setBoardTasks(prev =>
          patchTaskProgress(prev, checklistCard.id, {
            done: res.progress?.done ?? 0,
            total: res.progress?.total ?? 0,
          })
        );
      } catch {
        // revert on failure
        setTodos(prev =>
          prev.map(t => (t.id === todo.id ? { ...t, is_done: !next } : t))
        );
      }
    },
    [stackProjectId, checklistCard]
  );

  const onOpenAssign = useCallback(
    (card: Card) => {
      if (!stackProjectId) return;
      setAssignCard(card);
      setAssignSelect(
        card.assignee ? card.assignee.user_id : ""
      );
      setAssignModal(true);
    },
    [stackProjectId]
  );

  /** Resolves to true once the new assignee is saved. */
  const assignTask = async (taskId: string, userId: number | "") => {
    if (!stackProjectId) return false;
    try {
      const res = await updateProjectTask({
        project_id: stackProjectId,
        task_id: parseInt(taskId, 10),
        assignee_user_id: userId === "" ? null : userId,
      });
      window.dispatchEvent(new Event(TASK_CHANGED));
      if (res.task) {
        setBoardTasks(prev => prev.map(t => (t.id === taskId ? res.task : t)));
      }
      return true;
    } catch {
      showErrorNotification("Could not assign the task. Please try again.");
      return false;
    }
  };

  const handleSaveAssign = async () => {
    if (!assignCard) return;
    setIsSavingTask(true);
    const saved = await assignTask(assignCard.id, assignSelect);
    setIsSavingTask(false);
    if (!saved) return;
    setAssignModal(false);
    setAssignCard(null);
  };

  // One save at a time, in order, so quick changes can't overtake each other.
  const labelSaves = useRef(Promise.resolve());
  const changeLabels = (taskId: string, labels: string[]) => {
    if (!stackProjectId) return;
    const projectId = stackProjectId;
    setBoardTasks(prev =>
      prev.map(t => (t.id === taskId ? { ...t, badges: labels.map(label => ({ label })) } : t))
    );
    labelSaves.current = labelSaves.current.then(async () => {
      try {
        await updateProjectTask({ project_id: projectId, task_id: parseInt(taskId, 10), badges: labels });
        window.dispatchEvent(new Event(TASK_CHANGED));
      } catch {
        showErrorNotification("Could not save the labels. Please try again.");
        void loadBoard({ silent: true });
      }
    });
  };

  const setCommentCount = (taskId: string, comments: number) =>
    setBoardTasks(prev => prev.map(t => (t.id === taskId ? { ...t, comments } : t)));

  const usedLabels = boardTasks.flatMap(t => (t.badges ?? []).map(b => b.label));

  // The open task as it is on the board now, so moves and live updates show in the dialog.
  const openTask = boardTasks.find(t => t.id === checklistCard?.id);
  const openCard = openTask ? taskToCard(openTask) : checklistCard;
  const openTodos = todos.filter((t): t is StackTaskTodo => t != null);

  const handleStatusChange = (next: ColumnKey) => {
    if (!openTask || openTask.column_key === next) return;
    if (next === "complete" && openTodos.some(t => !t.is_done)) {
      setCompleteConfirmPending({ cardId: openTask.id });
      setCompleteConfirmOpen(true);
      return;
    }
    void performMoveToColumn(openTask.id, next);
  };

  const applySuggestedAssignee = useCallback(async () => {
    if (stackProjectId == null) return;
    try {
      const s = await getSuggestedAssignee(stackProjectId);
      if (s.suggested_user_id != null) {
        setNewTaskAssignee(s.suggested_user_id);
        setSuggestion({ userId: s.suggested_user_id, reason: s.reason });
      }
    } catch {
      showErrorNotification("Could not get a suggestion right now.");
    }
  }, [stackProjectId]);

  const openNewTask = useCallback((columnId: ColumnKey = "todo") => {
    setNewTaskAssignee("");
    setNewTaskLabels([]);
    setSuggestion(null);
    setNewTaskColumn(columnId);
    setTaskModal(true);
  }, []);

  const handleCreateTask = async (): Promise<boolean> => {
    if (!stackProjectId || !newTaskTitle.trim() || !hasBackend) return false;
    setIsSavingTask(true);
    try {
      const res = await createProjectTask({
        project_id: stackProjectId,
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim(),
        column_key: newTaskColumn,
        assignee_user_id:
          newTaskAssignee === "" ? undefined : Number(newTaskAssignee),
        badges: newTaskLabels,
      });
      if (res.task) {
        setBoardTasks(prev => [...prev, res.task]);
      }
      setNewTaskTitle("");
      setNewTaskDesc("");
      window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
      return true;
    } catch {
      showErrorNotification("Could not create the task. Please try again.");
      return false;
    } finally {
      setIsSavingTask(false);
    }
  };

  if (!hasBackend) {
    return (
      <div className="tm-main d-flex align-items-center justify-content-center p-4">
        <p className="text-muted text-center mb-0">
          Configure <code>VITE_BACKEND_URL</code> in Admin/.env to use Stack with your projects.
        </p>
      </div>
    );
  }

  const emptyText = searchTerm || onlyMine ? "No matching tasks" : "No tasks";
  // No project yet: the list is still on its way.
  const isWaiting = boardLoading || stackProjectId == null;
  const canDeleteAllComments = members.some(m => m.user_id === myUserId && m.role === "owner");
  const comments = isTalkOpen && stackProjectId != null && (
    <BoardComments
      key={stackProjectId}
      projectId={stackProjectId}
      comments={talk.comments}
      failed={talk.failed}
      tasks={boardTasks}
      people={members.map(m => ({ id: m.user_id, name: m.name, image: m.profileImage }))}
      myUserId={myUserId}
      canDeleteAll={canDeleteAllComments}
      isFullScreen={isMobile}
      onOpenTask={task => void onOpenChecklist(taskToCard(task), true)}
      onCountChange={setCommentCount}
      onClose={toggleTalk}
    />
  );
  // The windows over the board are the same on every screen size.
  const dialogs = (
    <>
      <NewTaskComposer
        isOpen={taskModal}
        onClose={() => setTaskModal(false)}
        projectName={projectName}
        title={newTaskTitle}
        onTitleChange={setNewTaskTitle}
        description={newTaskDesc}
        onDescriptionChange={setNewTaskDesc}
        statuses={COLUMN_ORDER.map(id => ({
          id,
          label: COLUMN_LABELS[id],
        }))}
        status={newTaskColumn}
        onStatusChange={setNewTaskColumn}
        people={members.map(m => ({ id: m.user_id, name: m.name, image: m.profileImage }))}
        assignee={newTaskAssignee}
        onAssigneeChange={setNewTaskAssignee}
        labels={newTaskLabels}
        onLabelsChange={setNewTaskLabels}
        usedLabels={usedLabels}
        onSuggest={() => void applySuggestedAssignee()}
        suggestionReason={
          suggestion && suggestion.userId === newTaskAssignee ? suggestion.reason : undefined
        }
        isBusy={isSavingTask}
        onCreate={handleCreateTask}
      />

      <BoardModal
        isOpen={assignModal}
        onClose={() => setAssignModal(false)}
        title="Assign task"
        subtitle="Choose who is working on this."
        submitLabel="Save"
        canSubmit
        isBusy={isSavingTask}
        onSubmit={handleSaveAssign}
      >
        {assignCard && <div className="tm-modal__task-preview">{assignCard.title}</div>}
        <PersonPicker
          label="Assign to"
          allowNone
          people={members.map(m => ({ id: m.user_id, name: m.name, image: m.profileImage }))}
          value={assignSelect}
          onChange={setAssignSelect}
        />
      </BoardModal>

      <TaskDialog
        isOpen={checklistOpen}
        onClose={() => setChecklistOpen(false)}
        projectId={stackProjectId}
        projectName={projectName}
        task={openCard}
        statuses={COLUMN_ORDER.map(id => ({ id, label: COLUMN_LABELS[id] }))}
        status={(openTask?.column_key ?? "todo") as ColumnKey}
        onStatusChange={handleStatusChange}
        people={members.map(m => ({ id: m.user_id, name: m.name, image: m.profileImage }))}
        assignee={openCard?.assignee?.user_id ?? ""}
        onAssigneeChange={userId => openCard && void assignTask(openCard.id, userId)}
        onLabelsChange={labels => openCard && changeLabels(openCard.id, labels)}
        usedLabels={usedLabels}
        todos={openTodos}
        isLoading={checklistLoading}
        onToggle={handleToggleTodo}
        newTodo={newTodoText}
        onNewTodoChange={setNewTodoText}
        onAddTodo={handleAddTodo}
        myUserId={myUserId}
        canDeleteAllComments={canDeleteAllComments}
        showsComments={showsComments}
        onShowComments={setShowsComments}
        onCommentCountChange={setCommentCount}
      />

      <BoardModal
        isOpen={completeConfirmOpen}
        onClose={() => {
          setCompleteConfirmOpen(false);
          setCompleteConfirmPending(null);
        }}
        title="Move to Complete?"
        submitLabel="Move anyway"
        canSubmit
        onSubmit={() => {
          const p = completeConfirmPending;
          setCompleteConfirmOpen(false);
          setCompleteConfirmPending(null);
          if (p) void performMoveToColumn(p.cardId, "complete");
        }}
      >
        <p className="tm-modal__message" data-autofocus tabIndex={-1}>
          Some subtasks are still open. You can finish them later.
        </p>
      </BoardModal>
    </>
  );

  if (isMobile) {
    return (
      <>
        <PhoneBoard
          columns={columns.map(({ id, label, cards }) => ({
            id,
            label,
            count: isWaiting ? null : cards.length,
            cards: isWaiting ? (
              <SkeletonCards count={SKELETON_CARDS[id]} />
            ) : cards.length === 0 ? (
              <p className="tm-column__empty">{emptyText}</p>
            ) : (
              cards.map(card => <TapCard key={card.id} card={card} status={id} onOpen={onOpenChecklist} />)
            ),
          }))}
          search={search}
          onSearchChange={setSearch}
          onlyMine={filterMyTasks}
          onToggleMine={() => setFilterMyTasks(f => !f)}
          onAddTask={openNewTask}
          newComments={talk.newCount}
          onShowComments={toggleTalk}
        />
        {comments}
        {dialogs}
      </>
    );
  }

  return (
    <div className="tm-main">
      {stackProjectId != null && (
        <InviteModal
          isOpen={inviteModal}
          onClose={() => setInviteModal(false)}
          projectId={stackProjectId}
          members={members}
          onInvited={() => window.dispatchEvent(new Event(STACK_COUNTS_REFRESH))}
        />
      )}
      <div className="tm-topbar">
        <nav className="tm-breadcrumb" aria-label="Breadcrumb">
          <span className="tm-breadcrumb__item tm-breadcrumb__item--muted">Projects</span>
          <ChevronRightSm />
          {picker || <h1 className="tm-breadcrumb__item">{projectName || <Bone w={120} h={12} />}</h1>}
        </nav>
        <div className="tm-topbar__right">
          <div className="tm-avatar-group">
            {members.slice(0, 3).map((m, i) => (
              <span
                key={m.user_id}
                className="tm-avatar-group__item"
                style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length], color: "#222", zIndex: 3 - i }}
                title={m.name}
              >
                {(m.initials || "?").slice(0, 2)}
                {/* Covers the initials, which show again if the photo can't load. */}
                {m.profileImage && (
                  <img
                    src={m.profileImage}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={e => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                )}
              </span>
            ))}
            {members.length > 3 && (
              <span
                className="tm-avatar-group__item tm-avatar-group__item--overflow"
                title={members.slice(3).map(m => m.name).join(", ")}
              >
                +{members.length - 3}
              </span>
            )}
          </div>
          <button
            type="button"
            className="om-head-btn"
            aria-label="Add teammate"
            title="Add teammate"
            disabled={stackProjectId == null}
            onClick={() => setInviteModal(true)}
          >
            <UserPlus size={16} aria-hidden />
          </button>
          <button type="button" className="tm-btn-primary" onClick={() => openNewTask()}>
            <PlusIcon size={14} />
            <span>New task</span>
          </button>
        </div>
      </div>

      <div className="tm-toolbar">
        <ProjectWorkGraph projectId={stackProjectId} />
        <div className="tm-toolbar__filters">
          <label className="tm-search">
            <SearchIcon />
            <input
              type="text"
              placeholder="Search tasks…"
              aria-label="Search tasks"
              autoComplete="off"
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Escape") setSearch("");
              }}
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")}>
                <i className="bx bx-x" aria-hidden />
              </button>
            )}
          </label>
          <button
            type="button"
            className={classnames("tm-tool-btn", { "is-active": filterMyTasks })}
            aria-pressed={filterMyTasks}
            onClick={() => setFilterMyTasks(f => !f)}
            title="Show only tasks assigned to you"
          >
            <i className="bx bx-user-check" aria-hidden />
            <span>My tasks</span>
          </button>
          <button
            type="button"
            className={classnames("tm-tool-btn", { "is-active": showsTalk })}
            aria-pressed={showsTalk}
            onClick={toggleTalk}
            title={showsTalk ? "Hide the comments" : "Show the comments"}
          >
            <MessageSquareText size={15} aria-hidden />
            <span>Comments</span>
            {talk.newCount > 0 && <b aria-label={`${talk.newCount} new`}>{talk.newCount}</b>}
          </button>
        </div>
      </div>

      <div className="tm-board-row">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="tm-board">
            {columns.map(col => (
              <KanbanColumn
                key={col.id}
                col={col}
                isLoading={isWaiting}
                emptyText={emptyText}
                onOpen={onOpenChecklist}
                onOpenAssign={onOpenAssign}
                onAddTask={openNewTask}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={null}>
            {activeDragPayload ? (
              <div className="tm-drag-overlay-card">
                <KanbanCard card={activeDragPayload.card} status={activeDragPayload.col.id} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
        {comments}
      </div>

      {dialogs}
    </div>
  );
};

export default KanbanBoard;
