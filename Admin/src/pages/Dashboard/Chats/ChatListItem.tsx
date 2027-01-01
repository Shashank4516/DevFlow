import React from "react";
import classnames from "classnames";
import { Pin } from "lucide-react";

import GroupBot from "../../../components/GroupBot";
import SeenBot from "../../../components/SeenBot";
import StatusBot from "../../../components/StatusBot";
import TypingDots from "../../../components/TypingDots";
import { ChatLastMessage, chatPreviewText, shortChatTime } from "./chatRow";

interface ChatListItemProps {
  name: string;
  image?: string | null;
  initials?: string;
  isChannel?: boolean;
  /** A group's id, for its bot. */
  channelId?: string | number;
  /** A person's status, shown as a small bot on their photo. */
  status?: string;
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
  channelId,
  status,
  isPinned,
  isSelected,
  unRead,
  lastMessage,
  typing,
  fallback,
  onSelect,
  menu,
}: ChatListItemProps) => {
  return (
    <li
      className={classnames("om-chatrow", {
        "is-active": isSelected,
        "is-unread": unRead > 0,
        "has-menu": !!menu,
      })}
    >
      <button type="button" className="om-chatrow__main" onClick={onSelect} aria-current={isSelected || undefined}>
        <span className={classnames("om-chatrow__avatar", { "is-channel": isChannel, "is-bot": !image && channelId != null })}>
          {image ? <img src={image} alt="" /> : channelId != null ? <GroupBot id={channelId} isBusy={!!typing} /> : initials}
          {!isChannel && <StatusBot status={status} />}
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
                !isChannel && (
                  // Keyed by message, so a new one starts asleep again.
                  <SeenBot
                    key={lastMessage.time}
                    isSeen={!!lastMessage.read}
                    size={16}
                    label={lastMessage.read ? "Seen" : "Sent"}
                  />
                )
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
