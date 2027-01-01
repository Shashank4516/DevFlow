import React from "react";

// interface
import { ChannelTypes } from "../../../data/chat";
import ChatListItem from "./ChatListItem";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";

interface ChannelProps {
  channel: ChannelTypes;
  selectedChat: string | number;
  onSelectChat: (id: number | string, isChannel?: boolean) => void;
}

const ChatChannel = ({ channel, selectedChat, onSelectChat }: ChannelProps) => (
  <ChatListItem
    isChannel
    channelId={channel.id}
    name={channel.name}
    image={(channel as any).profileImage}
    isSelected={!!selectedChat && selectedChat === channel.id}
    unRead={Number(channel.meta?.unRead || 0)}
    lastMessage={(channel as any).lastMessage}
    typing={typingLabel(useTyping(typingKey(true, channel.id)), true)}
    fallback={(channel as any).description || "Group chat"}
    onSelect={() => onSelectChat(channel.id, true)}
  />
);

export default ChatChannel;
