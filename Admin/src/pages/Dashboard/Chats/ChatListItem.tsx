import React from "react";
import classnames from "classnames";
import { Check, CheckCheck, Hash, Pin } from "lucide-react";

import TypingDots from "../../../components/TypingDots";
import { ChatLastMessage, chatPreviewText, shortChatTime } from "./chatRow";

interface ChatListItemProps {
  name: string;
  image?: string | null;
  initials?: string;
  isChannel?: boolean;
  isOnline?: boolean;
  isPinned?: boolean;
  isSelected: boolean;
  unRead: number;
  lastMessage?: ChatLastMessage;
  /** "typing…", while someone is. It takes the preview's place. */
  typing?: string | null;
  /** Shown when there is no message yet. */
  fallback: string;
  onSelect: () => void;
  /** The row's ⋯ menu. */
  menu?: React.ReactNode;
}

/** One chat in the list: photo, name and time, then the last message and what needs attention. */
const ChatListItem = ({
  name,
  image,
  initials,
  isChannel,
  isOnline,
  isPinned,
  isSelected,
  unRead,
  lastMessage,
  typing,
  fallback,
  onSelect,
  menu,
}: ChatListItemProps) => {
  const ticks = lastMessage?.read ? "Seen" : "Sent";
  const Ticks = lastMessage?.read ? CheckCheck : Check;
  return (
    <li
      className={classnames("om-chatrow", {
        "is-active": isSelected,
        "is-unread": unRead > 0,
        "has-menu": !!menu,
      })}
    >
      <button type="button" className="om-chatrow__main" onClick={onSelect} aria-current={isSelected || undefined}>
        <span className={classnames("om-chatrow__avatar", { "is-channel": isChannel })}>
          {image ? <img src={image} alt="" /> : isChannel ? <Hash size={16} aria-hidden /> : initials}
          {isOnline && <i className="om-presence" role="img" aria-label="Online" />}
        </span>
        <span className="om-chatrow__text">
          <span className="om-chatrow__line">
            <span className="om-chatrow__name">{name}</span>
            {isPinned && <Pin className="om-chatrow__pin" size={11} aria-label="Pinned" />}
            <span className="om-chatrow__time">{shortChatTime(lastMessage?.time)}</span>
          </span>
          <span className="om-chatrow__line">
            <span className={classnames("om-chatrow__preview", { "is-typing": !!typing })}>
              {typing && <TypingDots />}
              {typing || chatPreviewText(lastMessage) || fallback}
            </span>
            <span className="om-chatrow__status">
              {unRead > 0 ? (
                <span className="om-chatrow__badge" aria-label={`${unRead} unread`}>
                  {unRead > 99 ? "99+" : unRead}
                </span>
              ) : (
                lastMessage?.fromMe &&
                !isChannel && <Ticks size={14} aria-label={ticks} />
              )}
            </span>
          </span>
        </span>
      </button>
      {menu}
    </li>
  );
};

export default ChatListItem;
