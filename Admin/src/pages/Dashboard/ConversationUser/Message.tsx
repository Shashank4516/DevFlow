import React from "react";
import classnames from "classnames";
import { CornerUpLeft, Forward, Pin } from "lucide-react";

import { LargeBots, onlyBots } from "../../../components/botEmoji";
import GitHubMark from "../../../components/GitHubMark";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import { MessagesTypes } from "../../../data/messages";
import { useProfile } from "../../../hooks";
import { formateDate } from "../../../utils";
import MessageActions from "./MessageActions";
import { Attachments, Images } from "./MessageMedia";
import RepliedMessage from "./RepliedMessage";
import SeenStatus from "./SeenStatus";
import { useSwipeToReply } from "./useSwipeToReply";

const escapeForRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Turns "@owner/repo" into a link, and "@Member Name" into a highlight when that person
 * is in this chat. Longest names first, so "@Ann Lee" wins over "@Ann".
 */
const renderMessageText = (text: string, memberNames: string[], myName: string) => {
  const repo = "@[a-zA-Z0-9_.-]+\\/[a-zA-Z0-9_.-]+";
  const names = [...memberNames]
    .sort((a, b) => b.length - a.length)
    .map(escapeForRegex)
    .join("|");
  const pattern = names ? `(${repo}|@(?:${names})(?![\\p{L}\\p{N}]))` : `(${repo})`;
  return text.split(new RegExp(pattern, "gu")).map((part, index) => {
    const repoMatch = part.match(/^@([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)$/);
    if (repoMatch) {
      return (
        <a
          key={`repo-${repoMatch[1]}-${index}`}
          href={`https://github.com/${repoMatch[1]}`}
          target="_blank"
          rel="noreferrer"
          className="om-msg__repo"
        >
          <GitHubMark size={12} />
          {repoMatch[1]}
        </a>
      );
    }
    if (part.startsWith("@") && memberNames.includes(part.slice(1))) {
      return (
        <span
          key={`member-${index}`}
          className={classnames("om-msg__mention", { "is-me": part.slice(1) === myName })}
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={`text-${index}`}>{part}</React.Fragment>;
  });
};

const nameOf = (person: any) => `${person?.firstName || ""} ${person?.lastName || ""}`.trim();

interface MessageProps {
  message: MessagesTypes;
  chatUserDetails: any;
  onDelete: (messageId: string | number) => any;
  onTogglePin: (messageId: string | number) => void;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  isFromMe: boolean;
  onOpenForward: (message: MessagesTypes) => void;
  isChannel: boolean;
  /** First message in a run from the same sender: it carries the photo, name and time. */
  isGroupStart: boolean;
  /** My newest message. In a direct chat it says whether it has been seen. */
  isLatestFromMe: boolean;
}

const Message = ({
  message,
  chatUserDetails,
  onDelete,
  onTogglePin,
  onSetReplyData,
  isFromMe,
  onOpenForward,
  isChannel,
  isGroupStart,
  isLatestFromMe,
}: MessageProps) => {
  const { userProfile } = useProfile();
  const sender = isFromMe ? userProfile : isChannel ? message.meta.userData : chatUserDetails;
  const senderName = isFromMe ? "You" : nameOf(sender) || "Unknown";
  const memberNames: string[] = isChannel
    ? (chatUserDetails?.members || []).map(nameOf).filter(Boolean)
    : [];

  const replyOf = message.replyOf;
  const replyName = () => {
    const id = String(replyOf?.meta.sender);
    if (id === String(userProfile?.id ?? userProfile?.uid)) return "You";
    return nameOf(isChannel ? replyOf?.meta.userData : chatUserDetails) || "Unknown";
  };

  const isPinned = !!message.isPinned;
  const largeBots = message.text ? onlyBots(message.text) : null;
  const time = formateDate(message.time, "h:mm a");
  const onReply = () => onSetReplyData(message);
  const { rowRef, iconRef } = useSwipeToReply<HTMLDivElement, HTMLSpanElement>(onReply);

  return (
    <li
      className={classnames("om-msg", { "is-start": isGroupStart, "is-pinned": isPinned })}
      data-mid={message.mId}
    >
      <span className="om-msg__swipe" ref={iconRef} aria-hidden="true">
        <CornerUpLeft size={16} />
      </span>
      <div className="om-msg__row" ref={rowRef}>
        <div className="om-msg__gutter">
          {isGroupStart ? (
            <img src={sender?.profileImage || imagePlaceholder} alt="" />
          ) : (
            <time dateTime={new Date(message.time).toISOString()}>{formateDate(message.time, "h:mm")}</time>
          )}
        </div>

        <div className="om-msg__body">
          {isGroupStart && (
            <div className="om-msg__head">
              <span className="om-msg__name">{senderName}</span>
              <time dateTime={new Date(message.time).toISOString()}>{time}</time>
            </div>
          )}
          {(isPinned || message.meta.isForwarded) && (
            <div className="om-msg__tags">
              {isPinned && (
                <span>
                  <Pin size={11} aria-hidden /> Pinned
                </span>
              )}
              {message.meta.isForwarded && (
                <span>
                  <Forward size={12} aria-hidden /> Forwarded
                </span>
              )}
            </div>
          )}
          {replyOf && <RepliedMessage message={replyOf} name={replyName()} />}
          {message.text && (
            <p className="om-msg__text">
              {largeBots ? (
                <LargeBots bots={largeBots} />
              ) : (
                renderMessageText(message.text, memberNames, nameOf(userProfile))
              )}
            </p>
          )}
          {!!message.image?.length && <Images images={message.image} />}
          {!!message.attachments?.length && <Attachments attachments={message.attachments} />}
          {isLatestFromMe && !isChannel && (
            <SeenStatus isSeen={!!message.meta.read} readAt={message.meta.readAt} />
          )}
        </div>

        <MessageActions
          text={message.text}
          isPinned={isPinned}
          canDelete={isFromMe}
          onReply={onReply}
          onTogglePin={() => onTogglePin(message.mId)}
          onForward={() => onOpenForward(message)}
          onDelete={() => onDelete(message.mId)}
        />
      </div>
    </li>
  );
};

export default Message;
