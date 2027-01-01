import React from "react";
import { UncontrolledDropdown, DropdownToggle, DropdownMenu, DropdownItem } from "reactstrap";
import { Ellipsis, Pin, PinOff } from "lucide-react";

// interface
import { UserTypes } from "../../../data/chat";
import { STATUS_TYPES } from "../../../constants";
import ChatListItem from "./ChatListItem";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";

interface ChatUserProps {
  user: UserTypes;
  selectedChat: string | number;
  onSelectChat: (id: number | string) => void;
  onToggleFavourite?: (id: number | string) => void;
  isFavourite?: boolean;
}

const ChatUser = ({
  user,
  selectedChat,
  onSelectChat,
  onToggleFavourite,
  isFavourite = false,
}: ChatUserProps) => {
  const fullName = `${user.firstName} ${user.lastName}`;
  const typing = typingLabel(useTyping(typingKey(false, user.id)), false);

  return (
    <ChatListItem
      name={fullName}
      image={user.profileImage}
      initials={`${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()}
      isOnline={user.status === STATUS_TYPES.ACTIVE}
      isPinned={isFavourite}
      isSelected={!!selectedChat && selectedChat === user.id}
      unRead={Number(user.meta?.unRead || 0)}
      lastMessage={(user as any).lastMessage}
      typing={typing}
      fallback={(user as any).about || user.status || "Offline"}
      onSelect={() => onSelectChat(user.id)}
      menu={
        onToggleFavourite && (
          <UncontrolledDropdown className="om-chatrow__menu">
            <DropdownToggle tag="button" type="button" className="om-head-btn" aria-label={`Options for ${fullName}`}>
              <Ellipsis size={15} />
            </DropdownToggle>
            <DropdownMenu end className="app-menu">
              <DropdownItem className="app-menu__item" onClick={() => onToggleFavourite(user.id)}>
                {isFavourite ? <PinOff size={15} /> : <Pin size={15} />}
                {isFavourite ? "Unpin chat" : "Pin chat"}
              </DropdownItem>
            </DropdownMenu>
          </UncontrolledDropdown>
        )
      }
    />
  );
};

export default ChatUser;
