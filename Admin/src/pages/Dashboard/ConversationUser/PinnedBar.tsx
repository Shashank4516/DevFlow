import React, { useEffect, useRef, useState } from "react";
import classnames from "classnames";
import { ChevronDown, Pin, PinOff } from "lucide-react";

import { MessagesTypes } from "../../../data/messages";
import { formateDate } from "../../../utils";
import { jumpToMessage } from "./jumpToMessage";
import { messageSummary } from "./RepliedMessage";

interface PinnedBarProps {
  /** Newest pin first. */
  messages: MessagesTypes[];
  senderName: (message: MessagesTypes) => string;
  onUnpin: (messageId: string | number) => void;
  /** The list of every pin, also opened from the chat's menu. */
  isListOpen: boolean;
  onToggleList: (isOpen: boolean) => void;
}

/** More marks than this would be too thin to read. */
const MAX_MARKS = 5;

/**
 * The newest pinned message under the chat header. Clicking it goes to that message and moves
 * on to the next pin; the count opens them all.
 */
const PinnedBar = ({ messages, senderName, onUnpin, isListOpen, onToggleList }: PinnedBarProps) => {
  const [index, setIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const total = messages.length;
  const position = total ? index % total : 0;
  const current = messages[position];

  useEffect(() => {
    if (!isListOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) onToggleList(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onToggleList(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isListOpen, onToggleList]);

  if (!total && !isListOpen) return null;

  return (
    <div className="om-pins" ref={wrapRef}>
      {current && (
        <div className="om-pinned">
          <button
            type="button"
            className="om-pinned__main"
            title="Go to this message"
            onClick={() => {
              jumpToMessage(current.mId);
              setIndex((position + 1) % total);
            }}
          >
            {total > 1 && (
              <span className="om-pinned__marks" aria-hidden>
                {messages.slice(0, MAX_MARKS).map((message, mark) => (
                  <i
                    key={message.mId}
                    className={classnames({ "is-on": mark === Math.min(position, MAX_MARKS - 1) })}
                  />
                ))}
              </span>
            )}
            <Pin size={14} aria-hidden />
            <span className="om-pinned__preview">
              <strong>{senderName(current)}</strong>
              {messageSummary(current)}
            </span>
          </button>
          {total > 1 ? (
            <button
              type="button"
              className="om-pinned__all"
              aria-expanded={isListOpen}
              onClick={() => onToggleList(!isListOpen)}
            >
              {total} pinned
              <ChevronDown size={14} aria-hidden />
            </button>
          ) : (
            <button
              type="button"
              className="om-pinned__unpin"
              aria-label="Unpin message"
              title="Unpin"
              onClick={() => onUnpin(current.mId)}
            >
              <PinOff size={15} />
            </button>
          )}
        </div>
      )}

      {isListOpen && (
        <div className="om-pins__list" role="dialog" aria-label="Pinned messages">
          {total ? (
            <ul>
              {messages.map(message => (
                <li key={message.mId}>
                  <button
                    type="button"
                    className="om-pins__item"
                    onClick={() => {
                      onToggleList(false);
                      jumpToMessage(message.mId);
                    }}
                  >
                    <span className="om-pins__who">
                      <strong>{senderName(message)}</strong>
                      <time dateTime={new Date(message.time).toISOString()}>
                        {formateDate(message.time, "MMM d, h:mm a")}
                      </time>
                    </span>
                    <span className="om-pins__text">{messageSummary(message)}</span>
                  </button>
                  <button
                    type="button"
                    className="om-pinned__unpin"
                    aria-label="Unpin message"
                    title="Unpin"
                    onClick={() => onUnpin(message.mId)}
                  >
                    <PinOff size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing pinned yet. Pin a message to keep it here for everyone in this chat.</p>
          )}
        </div>
      )}
    </div>
  );
};

export default PinnedBar;
