import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import classnames from "classnames";
import { AtSign, Trash2 } from "lucide-react";

import { createTaskComment, deleteTaskComment, getTaskComments, type StackTaskComment } from "../../../api";
import SendDots from "../../../components/SendDots";
import { SkeletonLines } from "../../../components/Skeleton";
import { showErrorNotification } from "../../../helpers/notifications";
import { shortTime } from "../../../helpers/shortTime";
import { BOARD_CHANGED, type BoardChange } from "../../../hooks/useLiveEvents";
import { PersonAvatar, type PickerPerson } from "./BoardModal";
import { StatusIcon } from "./StatusIcon";

const FOLLOW_UP_MS = 5 * 60 * 1000;

/** The open task's comments, kept up to date while others write. `taskId` is null while no task is open. */
export const useTaskComments = (
  projectId: number | null,
  taskId: string | null,
  onCountChange: (taskId: string, count: number) => void
) => {
  const [comments, setComments] = useState<StackTaskComment[] | null>(null);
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
      setFailed(false);
      onCount.current(taskId, res.comments.length);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [projectId, taskId]);

  useEffect(() => {
    setComments(null);
    setFailed(false);
    void load();
    const onBoardChanged = (event: Event) => {
      const change = (event as CustomEvent<BoardChange>).detail || {};
      if (change.projectId != null && change.projectId !== projectId) return;
      if (change.taskId != null && String(change.taskId) !== taskId) return;
      void load();
    };
    window.addEventListener(BOARD_CHANGED, onBoardChanged);
    return () => {
      latest.current += 1;
      window.removeEventListener(BOARD_CHANGED, onBoardChanged);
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
    await load();
  };

  return { comments, failed, add, remove };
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

interface CommentListProps {
  comments: StackTaskComment[] | null;
  failed: boolean;
  /** False behind the other tab on phones. */
  isShown: boolean;
  people: PickerPerson[];
  myUserId: number | null;
  /** Project owners can delete anyone's comment. */
  canDeleteAll: boolean;
  onDelete: (commentId: string) => void;
}

export const CommentList = ({ comments, failed, isShown, people, myUserId, canDeleteAll, onDelete }: CommentListProps) => {
  // Deleting takes a second press on the same button.
  const [confirming, setConfirming] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastId = useRef<string>();
  /** Whether the newest comment was in view before this change. */
  const atEnd = useRef(true);

  // Like a chat: opens at the newest comment and follows new ones, unless you are reading further up.
  const newest = comments?.[comments.length - 1];
  useLayoutEffect(() => {
    if (!isShown) {
      lastId.current = undefined;
      atEnd.current = true;
      return;
    }
    const list = scrollRef.current;
    if (!list || !newest || newest.id === lastId.current) return;
    lastId.current = newest.id;
    if (atEnd.current || newest.author.user_id === myUserId) list.scrollTop = list.scrollHeight;
  }, [newest, myUserId, isShown]);

  if (!comments) {
    return (
      <div className="tm-comments">
        {failed ? (
          <p className="tm-comments__empty">Could not load the comments.</p>
        ) : (
          <SkeletonLines label="Loading comments" rows={3} />
        )}
      </div>
    );
  }
  if (!comments.length) {
    return (
      <div className="tm-comments tm-comments__empty">
        <StatusIcon status="inprogress" size={32} />
        <b>No comments yet</b>
        <span>Ask a question or share an update.</span>
      </div>
    );
  }

  const names = people.map(p => p.name);
  return (
    <div
      ref={scrollRef}
      className="tm-comments"
      onScroll={event => {
        const list = event.currentTarget;
        atEnd.current = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
      }}
    >
      <ul>
        {comments.map(({ id, author, text, created_at }, i) => {
          const previous = comments[i - 1];
          // Several in a row from one person share a name and photo.
          const isFollowUp =
            previous?.author.user_id === author.user_id &&
            new Date(created_at).getTime() - new Date(previous.created_at).getTime() < FOLLOW_UP_MS;
          const isConfirming = confirming === id;
          const index = people.findIndex(p => p.id === author.user_id);
          const time = new Date(created_at).toLocaleString();
          return (
            <li key={id} className={classnames("tm-comment", { "is-follow-up": isFollowUp })}>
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
                <p className="tm-comment__text" title={isFollowUp ? time : undefined}>
                  {renderText(text, names)}
                </p>
              </div>
              {(canDeleteAll || author.user_id === myUserId) && (
                <button
                  type="button"
                  className={classnames("tm-comment__delete", { "is-confirming": isConfirming })}
                  aria-label={isConfirming ? "Confirm deleting this comment" : "Delete comment"}
                  title="Delete comment"
                  onBlur={() => setConfirming(null)}
                  onClick={() => {
                    if (!isConfirming) return setConfirming(id);
                    setConfirming(null);
                    onDelete(id);
                  }}
                >
                  {isConfirming ? "Delete?" : <Trash2 size={14} aria-hidden />}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface CommentBoxProps {
  /** Who "@" offers. */
  people: PickerPerson[];
  /** Resolves to true once the comment is saved. */
  onSend: (text: string) => Promise<boolean>;
}

export const CommentBox = ({ people, onSend }: CommentBoxProps) => {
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

  const mention = (person: PickerPerson) => {
    if (start === null) return;
    const inserted = `@${person.name} `;
    pendingCaret.current = start + inserted.length;
    setText(text.slice(0, start) + inserted + text.slice(caret));
  };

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
        placeholder="Write a comment…"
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
