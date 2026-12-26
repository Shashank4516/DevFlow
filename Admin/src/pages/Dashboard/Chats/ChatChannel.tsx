import React from "react";
import { Link } from "react-router-dom";
import classnames from "classnames";

// interface
import { ChannelTypes } from "../../../data/chat";
import { ChatLastMessage, chatPreviewText } from "./chatRow";
import RowSide from "./RowSide";
import groupAvatar from "../../../assets/images/omega/group-avatar.svg";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";
import TypingDots from "../../../components/TypingDots";

interface ChannelProps {
  channel: ChannelTypes;
  selectedChat: string | number;
  onSelectChat: (id: number | string, isChannel?: boolean) => void;
}
const ChatChannel = ({ channel, selectedChat, onSelectChat }: ChannelProps) => {
  const unRead = Number(channel.meta?.unRead || 0);
  const isSelectedChat = !!selectedChat && selectedChat === channel.id;
  const lastMessage: ChatLastMessage | undefined = (channel as any).lastMessage;
  const typing = typingLabel(useTyping(typingKey(true, channel.id)), true);
  const subtitle =
    typing || chatPreviewText(lastMessage) || (channel as any).description || "Group chat";

  return (
    <li
      className={classnames("chat-row ws-row-item", { active: isSelectedChat, "is-unread": unRead > 0 })}
      onClick={() => onSelectChat(channel.id, true)}
    >
      <Link to="#" className="chat-row__link ws-row">
        <span className="ws-row__avatar">
          {(channel as any).profileImage ? (
            <img src={(channel as any).profileImage} alt="" />
          ) : (
            <img src={groupAvatar} alt="" width={40} height={40} />
          )}
        </span>
        <span className="ws-row__body">
          <span className="om-row__title">
            <span className="ws-row__name">{channel.name}</span>
          </span>
          <span className={classnames("ws-row__preview", { "is-typing": !!typing })}>
            {typing && <TypingDots />}
            {subtitle}
          </span>
        </span>
        <RowSide lastMessage={lastMessage} unRead={unRead} />
      </Link>
    </li>
  );
};

export default ChatChannel;
