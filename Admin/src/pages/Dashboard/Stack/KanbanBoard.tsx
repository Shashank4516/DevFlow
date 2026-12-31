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
import { CSS } from "@dnd-kit/utilities";
import {
  Button,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from "reactstrap";
import classnames from "classnames";
import { createSelector } from "reselect";

import { useRedux, useProfile } from "../../../hooks";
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
import { BoardModal, PersonPicker } from "./BoardModal";
import { STACK_COUNTS_REFRESH } from "./stackEvents";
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
  id: string;
  label: string;
  dotColor: string;
  countBg: string;
  countText: string;
  badgeBg: string;
  badgeText: string;
  barColor: string;
  cards: Card[];
}

const COLUMN_ORDER = ["todo", "inprogress", "review", "complete"] as const;
type ColumnKey = (typeof COLUMN_ORDER)[number];

const COLUMN_STYLES: Record<
  (typeof COLUMN_ORDER)[number],
  Omit<Column, "cards">
> = {
  todo: {
    id: "todo",
    label: "To Do",
    dotColor: "#FC736F",
    countBg: "rgba(252,115,111,0.14)",
    countText: "var(--om-tone-red)",
    badgeBg: "rgba(var(--om-ink-rgb), 0.06)",
    badgeText: "var(--om-800)",
    barColor: "#FC736F",
  },
  inprogress: {
    id: "inprogress",
    label: "In Progress",
    dotColor: "var(--df-accent)",
    countBg: "rgba(var(--df-accent-rgb), 0.08)",
    countText: "var(--om-tone-blue)",
    badgeBg: "rgba(var(--om-ink-rgb), 0.06)",
    badgeText: "var(--om-800)",
    barColor: "var(--df-accent)",
  },
  review: {
    id: "review",
    label: "Review",
    dotColor: "#F5BD4F",
    countBg: "rgba(245,189,79,0.16)",
    countText: "var(--om-tone-amber)",
    badgeBg: "rgba(var(--om-ink-rgb), 0.06)",
    badgeText: "var(--om-800)",
    barColor: "#F5BD4F",
  },
  complete: {
    id: "complete",
    label: "Complete",
    dotColor: "#22BD73",
    countBg: "rgba(34,189,115,0.14)",
    countText: "var(--om-tone-green)",
    badgeBg: "rgba(var(--om-ink-rgb), 0.06)",
    badgeText: "var(--om-800)",
    barColor: "#22BD73",
  },
};

function taskToCard(t: StackBoardTask): Card {
  const badges =
    t.badges && t.badges.length > 0 ? t.badges : [{ label: "Task" }];
  return {
    id: t.id,
    title: t.title,
    description: t.description || "",
    badges,
    progress: {
      done: t.progress?.done ?? 0,
      total: t.progress?.total ?? 0,
    },
    files: t.files ?? 0,
    comments: t.comments ?? 0,
    assignee: t.assignee ?? null,
  };
}

function buildColumnsFromTasks(
  tasks: StackBoardTask[],
  filterByUserId: number | null
): Column[] {
  const list =
    filterByUserId != null
      ? tasks.filter(
          t =>
            t.assignee != null && Number(t.assignee.user_id) === filterByUserId
        )
      : tasks;
  const byCol: Record<string, Card[]> = {
    todo: [],
    inprogress: [],
    review: [],
    complete: [],
  };
  for (const t of list) {
    const key = t.column_key as keyof typeof byCol;
    if (byCol[key]) {
      byCol[key].push(taskToCard(t));
    }
  }
  return COLUMN_ORDER.map(id => ({
    ...COLUMN_STYLES[id],
    cards: byCol[id] || [],
  }));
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

const KanbanIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <rect x="1" y="2" width="4" height="12" rx="1" fill="currentColor" />
    <rect
      x="6"
      y="2"
      width="4"
      height="8"
      rx="1"
      fill="currentColor"
      opacity="0.6"
    />
    <rect
      x="11"
      y="2"
      width="4"
      height="10"
      rx="1"
      fill="currentColor"
      opacity="0.4"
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

const BellIcon = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
    <path
      d="M10 2a6 6 0 0 0-6 6v3l-1.5 2.5h15L16 11V8a6 6 0 0 0-6-6z"
      stroke="#9E9E9E"
      strokeWidth="1.3"
    />
    <path d="M8.5 16.5a1.5 1.5 0 0 0 3 0" stroke="#9E9E9E" strokeWidth="1.3" />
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

const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="3" cy="8" r="1.5" fill="currentColor" />
    <circle cx="8" cy="8" r="1.5" fill="currentColor" />
    <circle cx="13" cy="8" r="1.5" fill="currentColor" />
  </svg>
);

const FolderSmIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
    <path
      d="M2 4.5C2 3.7 2.7 3 3.5 3H6L7.5 4.5H11C11.8 4.5 12.5 5.2 12.5 6V10.5C12.5 11.3 11.8 12 11 12H3C2.2 12 1.5 11.3 1.5 10.5V4.5H2Z"
      fill="#9E9E9E"
      opacity="0.5"
    />
    <path
      d="M1.5 6.5H12.5V10.5C12.5 11.3 11.8 12 11 12H3C2.2 12 1.5 11.3 1.5 10.5V6.5Z"
      fill="#9E9E9E"
    />
  </svg>
);

const ChatBubbleIcon = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
    <path
      d="M2 2h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8.5L6 12l-1-2H2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"
      stroke="#9E9E9E"
      strokeWidth="1.1"
    />
  </svg>
);

/* ─── Progress Bar ───────────────────────────────────────── */
const ProgressBar = ({
  done,
  total,
  color,
}: {
  done: number;
  total: number;
  color: string;
}) => {
  if (total <= 0) {
    return (
      <div
        className="tm-progress tm-progress--empty"
        title="Open the checklist on this card to add items. The bar reflects completed checklist items only."
      >
        <div className="tm-progress__header">
          <span className="tm-progress__label">Checklist</span>
        </div>
        <p className="tm-progress__hint">No checklist items yet</p>
      </div>
    );
  }

  const pct = Math.round((done / total) * 100);
  const safeTotal = Math.max(1, total);
  const clampedPct = Math.max(0, Math.min(100, pct));
  const activeSegments = Math.floor((clampedPct / 100) * safeTotal);
  const remainderPct = ((clampedPct / 100) * safeTotal - activeSegments) * 100;
  return (
    <div
      className="tm-progress"
      title="Progress reflects completed checklist items for this task."
    >
      <div className="tm-progress__header">
        <span className="tm-progress__label">Checklist progress</span>
        <span className="tm-progress__count">
          {done}/{total}
        </span>
      </div>
      <div className="tm-progress__segments" aria-hidden>
        {Array.from({ length: safeTotal }).map((_, i) => {
          const isActive = i < activeSegments;
          const isPartial = i === activeSegments && remainderPct > 0 && activeSegments < safeTotal;
          return (
            <span
              key={i}
              className={`tm-progress__segment${isActive ? " is-active" : ""}${isPartial ? " is-partial" : ""}`}
              style={
                isActive
                  ? ({ ["--tm-progress-color" as any]: color } as React.CSSProperties)
                  : isPartial
                    ? ({ ["--tm-progress-color" as any]: color, ["--tm-progress-partial" as any]: `${remainderPct}%` } as React.CSSProperties)
                    : undefined
              }
            />
          );
        })}
      </div>
    </div>
  );
};

/* ─── Kanban Card ─────────────────────────────────────────── */
const KanbanCard = ({
  card,
  col,
  onOpenChecklist,
  onOpenAssign,
}: {
  card: Card;
  col: Column;
  onOpenChecklist: (card: Card) => void;
  onOpenAssign: (card: Card) => void;
}) => {
  const a = card.assignee;
  return (
    <div className="tm-card">
      <div className="tm-card__header">
        <div className="tm-card__badges">
          {card.badges.map(b => (
            <span
              key={b.label}
              className="tm-card__badge"
              style={{ background: col.badgeBg, color: col.badgeText }}
            >
              {b.label}
            </span>
          ))}
          <span
            className="tm-card__badge tm-card__badge--id"
            title="Use this ID in commit messages or PR titles to automate task movement"
            style={{
              background: "rgba(var(--om-ink-rgb), 0.06)",
              color: "var(--om-500)",
              fontFamily: "monospace",
              letterSpacing: "0.02em",
            }}
          >
            DF-{card.id}
          </span>
        </div>
        <div className="tm-card__header-actions">
          <button
            type="button"
            className="tm-card__menu-btn"
            aria-label="Assign or reassign"
            title="Assign"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation();
              onOpenAssign(card);
            }}
          >
            <i className="bx bx-user-plus" style={{ fontSize: 16 }} aria-hidden />
          </button>
          <button
            type="button"
            className="tm-card__menu-btn"
            aria-label="Open checklist editor"
            title="Checklist"
            onPointerDown={e => e.stopPropagation()}
            onClick={() => onOpenChecklist(card)}
          >
            <DotsIcon />
          </button>
        </div>
      </div>
      <div className="tm-card__body">
        <h4 className="tm-card__title">{card.title}</h4>
        <p className="tm-card__desc">{card.description}</p>
      </div>
      <div className="tm-card__footer">
        <ProgressBar
          done={card.progress.done}
          total={card.progress.total}
          color={col.barColor}
        />
        <div className="tm-card__meta">
          <div className="tm-card__avatars tm-card__avatars--assignee">
            {a ? (
              a.profileImage ? (
                <img
                  src={a.profileImage}
                  alt=""
                  className="tm-card__avatar tm-card__avatar--img"
                />
              ) : (
                <span
                  className="tm-card__avatar"
                  style={{ background: AVATAR_COLORS[0], color: "#222" }}
                  title={a.name}
                >
                  {(a.initials || "?").slice(0, 2)}
                </span>
              )
            ) : (
              <span className="tm-card__avatar tm-card__avatar--empty" title="Unassigned">
                ?
              </span>
            )}
          </div>
          <div className="tm-card__tags">
            <span className="tm-card__tag">
              <FolderSmIcon />
              <span>{card.files}</span>
            </span>
            <span className="tm-card__tag">
              <ChatBubbleIcon />
              <span>{card.comments}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ─── Draggable card ──────────────────────────────────────── */
const DraggableKanbanCard = ({
  card,
  col,
  onOpenChecklist,
  onOpenAssign,
}: {
  card: Card;
  col: Column;
  onOpenChecklist: (card: Card) => void;
  onOpenAssign: (card: Card) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
    data: { columnId: col.id },
  });
  const style: React.CSSProperties = {
    transform: isDragging ? undefined : CSS.Translate.toString(transform),
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="tm-card-draggable"
      {...listeners}
      {...attributes}
    >
      {isDragging ? (
        <div className="tm-card tm-card--drop-placeholder" aria-hidden />
      ) : (
        <KanbanCard
          card={card}
          col={col}
          onOpenChecklist={onOpenChecklist}
          onOpenAssign={onOpenAssign}
        />
      )}
    </div>
  );
};

/* ─── Kanban Column ───────────────────────────────────────── */
const KanbanColumn = ({
  col,
  onOpenChecklist,
  onOpenAssign,
  onAddTask,
}: {
  col: Column;
  onOpenChecklist: (card: Card) => void;
  onOpenAssign: (card: Card) => void;
  onAddTask: (columnId: ColumnKey) => void;
}) => {
  const { setNodeRef, isOver } = useDroppable({ id: col.id });
  return (
    <div className={`tm-column tm-column--${col.id}`}>
      <div className="tm-column__header">
        <div className="tm-column__title">
          <div className="tm-column__title-left">
            <span
              className="tm-column__dot"
              style={{ background: col.dotColor }}
            />
            <span className="tm-column__label">{col.label}</span>
            <span
              className="tm-column__count"
              style={{ background: col.countBg, color: col.countText }}
            >
              {col.cards.length}
            </span>
          </div>
          <button
            type="button"
            className="tm-column__add-btn"
            aria-label={`Add card to ${col.label}`}
            onClick={() => onAddTask(col.id as ColumnKey)}
          >
            <PlusIcon size={14} />
          </button>
        </div>
      </div>
      <div
        ref={setNodeRef}
        className={`tm-column__cards${isOver ? " is-over" : ""}`}
      >
        {col.cards.map(card => (
          <DraggableKanbanCard
            key={card.id}
            card={card}
            col={col}
            onOpenChecklist={onOpenChecklist}
            onOpenAssign={onOpenAssign}
          />
        ))}
      </div>
    </div>
  );
};

/* ─── Main KanbanBoard ────────────────────────────────────── */
const KanbanBoard = () => {
  const { useAppSelector } = useRedux();
  const { userProfile } = useProfile();

  const layoutSel = createSelector(
    (state: any) => state.Layout,
    (l: any) => ({ stackProjectId: l.stackProjectId as number | null })
  );
  const { stackProjectId } = useAppSelector(layoutSel);

  const [activeTab, setActiveTab] = useState<"Dashboard">("Dashboard");
  const [boardTasks, setBoardTasks] = useState<StackBoardTask[]>([]);
  const [filterMyTasks, setFilterMyTasks] = useState(false);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [boardLoading, setBoardLoading] = useState(false);
  const [members, setMembers] = useState<StackMember[]>([]);
  const [taskModal, setTaskModal] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDesc, setNewTaskDesc] = useState("");
  const [newTaskAssignee, setNewTaskAssignee] = useState<number | "">("");
  const [newTaskColumn, setNewTaskColumn] = useState<ColumnKey>("todo");
  const [suggestion, setSuggestion] = useState<{ userId: number; reason: string } | null>(null);
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [assignModal, setAssignModal] = useState(false);
  const [assignCard, setAssignCard] = useState<Card | null>(null);
  const [assignSelect, setAssignSelect] = useState<number | "">("");
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [checklistCard, setChecklistCard] = useState<Card | null>(null);
  const [checklistLoading, setChecklistLoading] = useState(false);
  const [todos, setTodos] = useState<StackTaskTodo[]>([]);
  const [newTodoText, setNewTodoText] = useState("");
  const checklistInputRef = useRef<HTMLInputElement>(null);
  const checklistDone = todos.filter(t => t?.is_done).length;
  const checklistTotal = todos.filter(Boolean).length;
  const checklistPct = checklistTotal ? Math.round((checklistDone / checklistTotal) * 100) : 0;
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

  const columns = useMemo(
    () =>
      buildColumnsFromTasks(
        boardTasks,
        filterMyTasks && myUserId != null ? myUserId : null
      ),
    [boardTasks, filterMyTasks, myUserId]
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
        window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
      } catch {
        setBoardTasks(prevTasks);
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
    async (card: Card) => {
      if (!stackProjectId || !hasBackend) return;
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
      } finally {
        setChecklistLoading(false);
      }
    },
    [stackProjectId, hasBackend]
  );

  const handleAddTodo = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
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

  const handleSaveAssign = async () => {
    if (!stackProjectId || !assignCard) return;
    const v = assignSelect === "" ? null : Number(assignSelect);
    if (v !== null && (Number.isNaN(v) || v <= 0)) {
      return;
    }
    setIsSavingTask(true);
    try {
      const res = await updateProjectTask({
        project_id: stackProjectId,
        task_id: parseInt(assignCard.id, 10),
        assignee_user_id: v,
      });
      if (res.task) {
        setBoardTasks(prev =>
          prev.map(t => (t.id === assignCard.id ? res.task : t))
        );
      }
      setAssignModal(false);
      setAssignCard(null);
    } catch {
      showErrorNotification("Could not assign the task. Please try again.");
    } finally {
      setIsSavingTask(false);
    }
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
    setSuggestion(null);
    setNewTaskColumn(columnId);
    setTaskModal(true);
  }, []);

  const handleCreateTask = async () => {
    if (!stackProjectId || !newTaskTitle.trim() || !hasBackend) return;
    setIsSavingTask(true);
    try {
      const res = await createProjectTask({
        project_id: stackProjectId,
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim(),
        column_key: newTaskColumn,
        assignee_user_id:
          newTaskAssignee === "" ? undefined : Number(newTaskAssignee),
      });
      if (res.task) {
        setBoardTasks(prev => [...prev, res.task]);
      }
      setNewTaskTitle("");
      setNewTaskDesc("");
      setNewTaskAssignee("");
      setTaskModal(false);
      window.dispatchEvent(new Event(STACK_COUNTS_REFRESH));
    } catch {
      showErrorNotification("Could not create the task. Please try again.");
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

  if (stackProjectId == null) {
    return (
      <div className="tm-main d-flex align-items-center justify-content-center p-4">
        <p className="text-muted text-center mb-0">
          {boardLoading ? "Loading…" : "Create or select a project in the Stack sidebar."}
        </p>
      </div>
    );
  }

  return (
    <div className="tm-main">
      <div className="tm-topbar">
        <nav className="tm-breadcrumb" aria-label="breadcrumb">
          <span className="tm-breadcrumb__item tm-breadcrumb__item--muted">
            Project
          </span>
          <ChevronRightSm />
          <span className="tm-breadcrumb__item">{projectName || "…"}</span>
        </nav>
        <div className="tm-topbar__right">
          <button type="button" className="tm-topbar__icon-btn" aria-label="Notifications">
            <BellIcon />
          </button>
        </div>
      </div>

      <div className="tm-subheader">
        <div className="tm-subheader__top">
          <div className="tm-subheader__left">
            <h1 className="tm-subheader__title">{projectName || "Project"}</h1>
          </div>
          <div className="tm-subheader__actions">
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
                  style={{ background: "var(--om-violet-50)", color: "var(--om-violet)" }}
                >
                  +{members.length - 3}
                </span>
              )}
            </div>
            <button
              type="button"
              className="tm-btn-primary"
              onClick={() => openNewTask()}
            >
              <PlusIcon size={14} />
              <span>New Task</span>
            </button>
          </div>
        </div>

        <ProjectWorkGraph projectId={stackProjectId} />

        <div className="tm-subheader__bottom">
          <div className="tm-tabs">
            {(["Dashboard"] as const).map(t => (
              <button
                key={t}
                type="button"
                className={`tm-tabs__tab ${activeTab === t ? "is-active" : ""}`}
                onClick={() => setActiveTab(t)}
              >
                {t === "Dashboard" && <KanbanIcon />}
                {t}
              </button>
            ))}
          </div>
          <div className="tm-filters">
            <div className="tm-search">
              <SearchIcon />
              <span className="tm-search__placeholder">Search…</span>
            </div>
            <button
              type="button"
              className={`tm-filter-btn${filterMyTasks ? " is-active" : ""}`}
              onClick={() => setFilterMyTasks(f => !f)}
              title="Show only tasks assigned to you"
            >
              <i className="bx bx-user-check" aria-hidden />
              <span>My tasks</span>
            </button>
          </div>
        </div>
      </div>

      {boardLoading && (
        <p className="px-4 py-2 small text-muted mb-0">Loading board…</p>
      )}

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
              onOpenChecklist={onOpenChecklist}
              onOpenAssign={onOpenAssign}
              onAddTask={openNewTask}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeDragPayload ? (
            <div className="tm-drag-overlay-card">
              <KanbanCard
                card={activeDragPayload.card}
                col={activeDragPayload.col}
                onOpenChecklist={onOpenChecklist}
                onOpenAssign={() => {}}
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <BoardModal
        isOpen={taskModal}
        onClose={() => setTaskModal(false)}
        title="New task"
        subtitle={projectName ? `In ${projectName}` : undefined}
        icon="bx bx-task"
        submitLabel={`Add to ${COLUMN_STYLES[newTaskColumn].label}`}
        canSubmit={!!newTaskTitle.trim()}
        isBusy={isSavingTask}
        hint="Give your task a title"
        onSubmit={handleCreateTask}
      >
        <div className="tm-modal__field">
          <label className="tm-modal__label" htmlFor="tm-task-title">
            Title
          </label>
          <input
            id="tm-task-title"
            data-autofocus
            type="text"
            placeholder="What needs to be done?"
            autoComplete="off"
            value={newTaskTitle}
            onChange={e => setNewTaskTitle(e.target.value)}
          />
        </div>
        <div className="tm-modal__field">
          <label className="tm-modal__label" htmlFor="tm-task-description">
            Description <span>Optional</span>
          </label>
          <textarea
            id="tm-task-description"
            rows={3}
            placeholder="Add any details"
            value={newTaskDesc}
            onChange={e => setNewTaskDesc(e.target.value)}
          />
        </div>
        <div className="tm-modal__field">
          <span className="tm-modal__label">Status</span>
          <div className="tm-modal__statuses" role="radiogroup" aria-label="Status">
            {COLUMN_ORDER.map(id => (
              <label
                key={id}
                className={`tm-modal__status${newTaskColumn === id ? " is-selected" : ""}`}
              >
                <input
                  type="radio"
                  name="tm-task-status"
                  checked={newTaskColumn === id}
                  onChange={() => setNewTaskColumn(id)}
                />
                <i style={{ background: COLUMN_STYLES[id].dotColor }} />
                {COLUMN_STYLES[id].label}
              </label>
            ))}
          </div>
        </div>
        <PersonPicker
          label="Assign to"
          allowNone
          people={members.map(m => ({
            id: m.user_id,
            name: m.name,
            image: m.profileImage,
            note: suggestion?.userId === m.user_id ? suggestion.reason : undefined,
          }))}
          value={newTaskAssignee}
          onChange={setNewTaskAssignee}
          headerAction={
            <button
              type="button"
              className="tm-modal__link"
              title="Picks the teammate with the fewest open tasks"
              onClick={() => void applySuggestedAssignee()}
            >
              <i className="bx bxs-magic-wand" />
              Suggest
            </button>
          }
        />
      </BoardModal>

      <BoardModal
        isOpen={assignModal}
        onClose={() => setAssignModal(false)}
        title="Assign task"
        subtitle="Choose who is working on this."
        icon="bx bxs-user-check"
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

      <Modal
        isOpen={completeConfirmOpen}
        toggle={() => {
          setCompleteConfirmOpen(false);
          setCompleteConfirmPending(null);
        }}
        centered
      >
        <ModalHeader
          toggle={() => {
            setCompleteConfirmOpen(false);
            setCompleteConfirmPending(null);
          }}
        >
          Move to Complete?
        </ModalHeader>
        <ModalBody>
          <p className="small text-muted mb-0">
            This task still has unchecked checklist items. You can finish them
            later, or move to Complete anyway.
          </p>
        </ModalBody>
        <ModalFooter className="border-0 pt-0">
          <Button
            color="secondary"
            outline
            type="button"
            onClick={() => {
              setCompleteConfirmOpen(false);
              setCompleteConfirmPending(null);
            }}
          >
            Cancel
          </Button>
          <Button
            color="primary"
            type="button"
            onClick={() => {
              const p = completeConfirmPending;
              setCompleteConfirmOpen(false);
              setCompleteConfirmPending(null);
              if (p) void performMoveToColumn(p.cardId, "complete");
            }}
          >
            Move anyway
          </Button>
        </ModalFooter>
      </Modal>

      <Modal
        isOpen={checklistOpen}
        toggle={() => setChecklistOpen(false)}
        centered
        className="tm-modal tm-checklist"
        contentClassName="tm-modal__card"
        onOpened={() => checklistInputRef.current?.focus()}
      >
        <div className="tm-modal__head">
          <span className="tm-modal__icon" aria-hidden="true">
            <i className="bx bx-list-check" />
          </span>
          <div className="tm-modal__heading">
            <h2 className="tm-modal__title text-truncate">{checklistCard?.title || "Checklist"}</h2>
            <p className="tm-modal__subtitle">
              {checklistCard ? `DF-${checklistCard.id} · ` : ""}
              {checklistTotal === 0
                ? "Break this task into small steps"
                : `${checklistDone} of ${checklistTotal} done`}
            </p>
          </div>
          <button
            type="button"
            className="tm-modal__close"
            aria-label="Close"
            onClick={() => setChecklistOpen(false)}
          >
            <i className="bx bx-x" />
          </button>
        </div>

        {checklistTotal > 0 && (
          <div className="tm-checklist__progress" aria-hidden="true">
            <span
              className={classnames("tm-checklist__bar", { "is-complete": checklistPct === 100 })}
              style={{ width: `${checklistPct}%` }}
            />
          </div>
        )}

        <div className="tm-checklist__body">
          {checklistLoading && todos.length === 0 ? (
            <ul className="tm-checklist__list" aria-busy="true">
              {[0, 1, 2].map(i => (
                <li key={i} className="tm-checklist__skeleton" />
              ))}
            </ul>
          ) : todos.length === 0 ? (
            <div className="tm-checklist__empty">
              <span className="tm-checklist__empty-icon">
                <i className="bx bx-task" />
              </span>
              <p className="tm-checklist__empty-title">No subtasks yet</p>
              <p className="tm-checklist__empty-text">
                Add the steps it takes to finish this task. The card shows how many are done.
              </p>
            </div>
          ) : (
            <ul className="tm-checklist__list">
              {todos.filter((t): t is StackTaskTodo => t != null).map(t => (
                <li key={t.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={!!t.is_done}
                    onClick={() => handleToggleTodo(t)}
                    className={classnames("tm-checklist__item", { "is-done": !!t.is_done })}
                  >
                    <span className="tm-checklist__box" aria-hidden="true">
                      <i className="bx bx-check" />
                    </span>
                    <span className="tm-checklist__text">{t.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form className="tm-checklist__add" onSubmit={handleAddTodo}>
          <label className="tm-checklist__field">
            <i className="bx bx-plus" aria-hidden="true" />
            <input
              ref={checklistInputRef}
              type="text"
              placeholder="Add a subtask…"
              value={newTodoText}
              onChange={e => setNewTodoText(e.target.value)}
              disabled={!checklistCard}
              aria-label="New subtask"
            />
          </label>
          <button
            type="submit"
            className="tm-modal__btn is-primary"
            disabled={!checklistCard || !newTodoText.trim()}
          >
            Add
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default KanbanBoard;
