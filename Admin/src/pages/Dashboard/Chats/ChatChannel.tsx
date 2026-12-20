import React from "react";
import { Link } from "react-router-dom";
import classnames from "classnames";

// interface
import { ChannelTypes } from "../../../data/chat";
import { ChatLastMessage, chatPreviewText } from "./chatRow";
import RowSide from "./RowSide";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";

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
          <span className="ws-row__initials ws-row__initials--channel">#</span>
        </span>
        <span className="ws-row__body">
          <span className="ws-row__name">{channel.name}</span>
          <span className={classnames("ws-row__preview", { "is-typing": !!typing })}>{subtitle}</span>
        </span>
        <RowSide lastMessage={lastMessage} unRead={unRead} />
      </Link>
    </li>
  );
};

export default ChatChannel;
