import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import classnames from "classnames";
import { AtSign, Ellipsis, Reply, Trash2 } from "lucide-react";

import { createTaskComment, deleteTaskComment, getTaskComments, type StackTaskComment, type StackTaskEvent } from "../../../api";
import { LargeBots, onlyBots } from "../../../components/botEmoji";
import EmojiButton, { useInsertEmoji } from "../../../components/botEmoji/EmojiButton";
import SendDots from "../../../components/SendDots";
import { SkeletonLines } from "../../../components/Skeleton";
import { showErrorNotification } from "../../../helpers/notifications";
import { shortTime } from "../../../helpers/shortTime";
import { BOARD_CHANGED, type BoardChange } from "../../../hooks/useLiveEvents";
import { PersonAvatar, type PickerPerson } from "./BoardModal";
import { COMMENTS_CHANGED, TASK_CHANGED } from "./stackEvents";
import { buildTimeline, CLOSE_MS, TaskEvent, type TimelineItem } from "./TaskEvent";

/** The open task's comments and history, kept up to date while others write. `taskId` is null while no task is open. */
export const useTaskComments = (
  projectId: number | null,
  taskId: string | null,
  onCountChange: (taskId: string, count: number) => void
) => {
  const [comments, setComments] = useState<StackTaskComment[] | null>(null);
  const [events, setEvents] = useState<StackTaskEvent[]>([]);
  const [failed, setFailed] = useState(false);
  // Only the newest answer counts: an older one may miss a comment sent since.
  const latest = useRef(0);
  const onCount = useRef(onCountChange);
  onCount.current = onCountChange;

  const load = useCallback(async () => {
    if (projectId == null || taskId == null) return;
    latest.current += 1;
    const request = latest.current;
    try {
      const res = await getTaskComments({ project_id: projectId, task_id: Number(taskId) });
      if (request !== latest.current) return;
      setComments(res.comments);
      setEvents(res.events ?? []);
      setFailed(false);
      onCount.current(taskId, res.comments.length);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [projectId, taskId]);

  useEffect(() => {
    setComments(null);
    setEvents([]);
    setFailed(false);
    void load();
    const onBoardChanged = (event: Event) => {
      const change = (event as CustomEvent<BoardChange>).detail || {};
      if (change.projectId != null && change.projectId !== projectId) return;
      if (change.taskId != null && String(change.taskId) !== taskId) return;
      void load();
    };
    window.addEventListener(BOARD_CHANGED, onBoardChanged);
    window.addEventListener(TASK_CHANGED, load);
    return () => {
      latest.current += 1;
      window.removeEventListener(BOARD_CHANGED, onBoardChanged);
      window.removeEventListener(TASK_CHANGED, load);
    };
  }, [load, projectId, taskId]);

  /** Resolves to true once the comment is saved. */
  const add = async (text: string) => {
    if (projectId == null || taskId == null) return false;
    try {
      await createTaskComment({ project_id: projectId, task_id: Number(taskId), text });
    } catch {
      showErrorNotification("Could not send the comment. Please try again.");
      return false;
    }
    window.dispatchEvent(new Event(COMMENTS_CHANGED));
    await load();
    return true;
  };

  const remove = async (commentId: string) => {
    if (projectId == null || taskId == null) return;
    try {
      await deleteTaskComment({ project_id: projectId, task_id: Number(taskId), comment_id: Number(commentId) });
    } catch {
      showErrorNotification("Could not delete the comment. Please try again.");
    }
    window.dispatchEvent(new Event(COMMENTS_CHANGED));
    await load();
  };

  return { comments, events, failed, add, remove };
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Links become links, and "@First Last" of a teammate stands out. */
const renderText = (text: string, names: string[]) => {
  const mentions = names.filter(Boolean).map(name => `@${escapeRegExp(name)}`);
  const pattern = new RegExp(`(${["https?://[^\\s]+", ...mentions].join("|")})`, "gi");
  // With one capture group, every second part is a match.
  return text.split(pattern).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("@")) {
      return (
        <span key={index} className="tm-comment__mention">
          {part}
        </span>
      );
    }
    return (
      <a key={index} href={part} target="_blank" rel="noopener noreferrer">
        {part}
      </a>
    );
  });
};

interface CommentRowProps {
  comment: StackTaskComment;
  /** The comment right above it. */
  previous?: StackTaskComment;
  people: PickerPerson[];
  /** Who can be mentioned. */
  names: string[];
  canDelete: boolean;
  onDelete: () => void;
  /** Where several tasks are mixed: the task it is on. */
  about?: React.ReactNode;
  onReply?: () => void;
}

export const CommentRow = ({ comment, previous, people, names, canDelete, onDelete, about, onReply }: CommentRowProps) => {
  // Deleting takes a second press on the same button.
  const [isConfirming, setIsConfirming] = useState(false);
  const { author, text, created_at } = comment;
  // Several in a row from one person share a name and photo.
  const isFollowUp =
    previous?.author.user_id === author.user_id &&
    new Date(created_at).getTime() - new Date(previous.created_at).getTime() < CLOSE_MS;
  const largeBots = onlyBots(text);
  const index = people.findIndex(p => p.id === author.user_id);
  const time = new Date(created_at).toLocaleString();
  return (
    <li className={classnames("tm-comment", { "is-follow-up": isFollowUp })}>
      {!isFollowUp && (
        <PersonAvatar name={author.name} image={author.profileImage || undefined} index={Math.max(0, index)} />
      )}
      <div className="tm-comment__main">
        {!isFollowUp && (
          <div className="tm-comment__head">
            <b>{author.name}</b>
            <time dateTime={created_at} title={time}>
              {shortTime(created_at)}
            </time>
          </div>
        )}
        {!isFollowUp && about}
        <p className="tm-comment__text" title={isFollowUp ? time : undefined}>
          {largeBots ? <LargeBots bots={largeBots} /> : renderText(text, names)}
        </p>
      </div>
      {onReply && !isFollowUp && !isConfirming && (
        <button type="button" className="tm-comment__reply" aria-label="Reply" title="Reply" onClick={onReply}>
          <Reply size={14} aria-hidden />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          className={classnames("tm-comment__delete", { "is-confirming": isConfirming })}
          aria-label={isConfirming ? "Confirm deleting this comment" : "Delete comment"}
          title="Delete comment"
          onBlur={() => setIsConfirming(false)}
          onClick={() => {
            setIsConfirming(!isConfirming);
            if (isConfirming) onDelete();
          }}
        >
          {isConfirming ? "Delete?" : <Trash2 size={14} aria-hidden />}
        </button>
      )}
    </li>
  );
};

interface TaskTimelineProps {
  comments: StackTaskComment[] | null;
  events: StackTaskEvent[];
  failed: boolean;
  /** False behind the other tab on phones. */
  isShown: boolean;
  people: PickerPerson[];
  myUserId: number | null;
  /** Project owners can delete anyone's comment. */
  canDeleteAll: boolean;
  onDelete: (commentId: string) => void;
}

/** More changes in a row than this fold away, so they don't bury the conversation. */
const MAX_IN_A_ROW = 4;

/** The comments, with what happened to the task in between. */
export const TaskTimeline = ({
  comments,
  events,
  failed,
  isShown,
  people,
  myUserId,
  canDeleteAll,
  onDelete,
}: TaskTimelineProps) => {
  const [showsAll, setShowsAll] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSeen = useRef<string>();
  /** Whether the newest entry was in view before this change. */
  const atEnd = useRef(true);
  const timeline = useMemo(() => buildTimeline(comments ?? [], events), [comments, events]);

  // Like a chat: opens at the newest entry and follows new ones, unless you are reading further up.
  const newest = timeline[timeline.length - 1];
  const newestKey = comments && newest ? `${newest.kind}-${newest.id}` : undefined;
  const isMyComment = newest?.kind === "comment" && newest.author.user_id === myUserId;
  useLayoutEffect(() => {
    if (!isShown || !newestKey) {
      lastSeen.current = undefined;
      atEnd.current = true;
      return;
    }
    const list = scrollRef.current;
    if (!list || newestKey === lastSeen.current) return;
    lastSeen.current = newestKey;
    if (atEnd.current || isMyComment) list.scrollTop = list.scrollHeight;
  }, [newestKey, isMyComment, isShown]);

  if (!comments) {
    return (
      <div className="tm-comments">
        {failed ? (
          <p className="tm-comments__failed">Could not load the activity.</p>
        ) : (
          <SkeletonLines label="Loading activity" rows={3} />
        )}
      </div>
    );
  }

  const names = people.map(p => p.name);

  const rows: React.ReactNode[] = [];
  for (let i = 0; i < timeline.length; i += 1) {
    const item = timeline[i];
    if (item.kind === "comment") {
      const previous = timeline[i - 1];
      rows.push(
        <CommentRow
          key={`comment-${item.id}`}
          comment={item}
          previous={previous?.kind === "comment" ? previous : undefined}
          people={people}
          names={names}
          canDelete={canDeleteAll || item.author.user_id === myUserId}
          onDelete={() => onDelete(item.id)}
        />
      );
      continue;
    }
    let end = i;
    while (end < timeline.length && timeline[end].kind === "event") end += 1;
    // The newest two stay; "created" always does, as the start of the line.
    const first = item.type === "created" ? i + 1 : i;
    const hidden = end - first - (MAX_IN_A_ROW - 2);
    const folds = !showsAll && end - i > MAX_IN_A_ROW;
    for (let j = i; j < end; j += 1) {
      const event = timeline[j];
      if (folds && j >= first && j < first + hidden) {
        if (j === first) {
          rows.push(
            <li key={`more-${event.id}`} className="tm-event">
              <span className="tm-event__icon" aria-hidden="true">
                <Ellipsis size={14} />
              </span>
              <button type="button" onClick={() => setShowsAll(true)}>
                Show {hidden} more changes
              </button>
            </li>
          );
        }
      } else if (event.kind === "event") {
        rows.push(<TaskEvent key={`event-${event.id}`} event={event} myUserId={myUserId} />);
      }
    }
    i = end - 1;
  }

  return (
    <div
      ref={scrollRef}
      className="tm-comments"
      onScroll={event => {
        const list = event.currentTarget;
        atEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      }}
    >
      <ul>{rows}</ul>
    </div>
  );
};

interface CommentBoxProps {
  placeholder?: string;
  /** The cursor moves into the box when this changes. */
  focusOn?: unknown;
  /** Who "@" offers. */
  people: PickerPerson[];
  /** Resolves to true once the comment is saved. */
  onSend: (text: string) => Promise<boolean>;
}

export const CommentBox = ({ placeholder = "Write a comment…", focusOn, people, onSend }: CommentBoxProps) => {
  const [text, setText] = useState("");
  const [caret, setCaret] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [active, setActive] = useState(0);
  /** Where the "@" is whose list was closed with Escape. */
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingCaret = useRef<number | null>(null);
  // The dialog closes on Escape keyup; this keeps the same key press from closing both.
  const swallowEscape = useRef(false);

  const match = text.slice(0, caret).match(/(^|\s)@([^@\n]{0,30})$/);
  const start = match ? (match.index ?? 0) + match[1].length : null;
  const term = match ? match[2].toLowerCase() : "";
  const matches =
    match && start !== dismissedAt
      ? people.filter(({ name }) => name.toLowerCase().startsWith(term) || name.toLowerCase().includes(` ${term}`))
      : [];

  useEffect(() => setActive(0), [term, start]);

  // Puts the cursor straight after an inserted name.
  useLayoutEffect(() => {
    const next = pendingCaret.current;
    if (next === null) return;
    pendingCaret.current = null;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(next, next);
    setCaret(next);
  }, [text]);

  const focusedOn = useRef(focusOn);
  useEffect(() => {
    if (focusedOn.current === focusOn) return;
    focusedOn.current = focusOn;
    inputRef.current?.focus();
  }, [focusOn]);

  const mention = (person: PickerPerson) => {
    if (start === null) return;
    const inserted = `@${person.name} `;
    pendingCaret.current = start + inserted.length;
    setText(text.slice(0, start) + inserted + text.slice(caret));
  };

  const insertEmoji = useInsertEmoji(inputRef, text, (next, position) => {
    setText(next);
    setCaret(position);
  });

  /** The @ button: types the "@" for you, which opens the list of teammates. */
  const startMention = () => {
    const before = text.slice(0, caret);
    const inserted = before && !/\s$/.test(before) ? " @" : "@";
    pendingCaret.current = caret + inserted.length;
    setDismissedAt(null);
    setText(before + inserted + text.slice(caret));
  };

  const send = async () => {
    if (!text.trim() || isSending) return;
    setIsSending(true);
    const sent = await onSend(text.trim());
    setIsSending(false);
    if (sent) {
      setText("");
      setCaret(0);
      setDismissedAt(null);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (matches.length) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) {
        event.preventDefault();
        setActive((active + step + matches.length) % matches.length);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        mention(matches[active] ?? matches[0]);
        return;
      }
      if (event.key === "Escape") {
        swallowEscape.current = true;
        setDismissedAt(start);
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <form
      className="tm-comment-box"
      onSubmit={event => {
        event.preventDefault();
        void send();
      }}
    >
      {matches.length > 0 && (
        <div className="tm-modal__popover">
          <ul className="tm-modal__options" role="listbox" aria-label="Mention a teammate">
            {matches.map((person, index) => (
              <li
                key={person.id}
                role="option"
                aria-selected={index === active}
                className={classnames("tm-modal__option", { "is-active": index === active })}
                // Keeps the cursor in the comment.
                onMouseDown={event => event.preventDefault()}
                onMouseMove={() => setActive(index)}
                onClick={() => mention(person)}
              >
                <PersonAvatar name={person.name} image={person.image} index={index} />
                <span className="tm-modal__select-text">{person.name}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <textarea
        ref={inputRef}
        rows={1}
        placeholder={placeholder}
        aria-label="Write a comment"
        maxLength={2000}
        readOnly={isSending}
        value={text}
        onChange={event => {
          setText(event.target.value);
          setCaret(event.target.selectionStart);
        }}
        onSelect={event => setCaret(event.currentTarget.selectionStart)}
        onKeyDown={onKeyDown}
        onKeyUp={event => {
          if (event.key === "Escape" && swallowEscape.current) {
            swallowEscape.current = false;
            event.stopPropagation();
          }
        }}
      />
      <button
        type="button"
        className="tm-comment-box__tool"
        aria-label="Mention a teammate"
        title="Mention a teammate"
        disabled={!people.length || isSending}
        onMouseDown={event => event.preventDefault()}
        onClick={startMention}
      >
        <AtSign size={16} aria-hidden />
      </button>
      <EmojiButton className="tm-comment-box__tool" disabled={isSending} onPick={insertEmoji} />
      <button
        type="submit"
        className="tm-comment-box__send"
        aria-label="Send comment"
        title="Send"
        disabled={!text.trim() || isSending}
      >
        <SendDots isSending={isSending} />
      </button>
    </form>
  );
};
