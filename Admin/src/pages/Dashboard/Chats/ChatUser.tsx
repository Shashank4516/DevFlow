import React from "react";
import { Link } from "react-router-dom";
import classnames from "classnames";
import {
  UncontrolledDropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem,
} from "reactstrap";

// interface
import { UserTypes } from "../../../data/chat";
import { STATUS_TYPES } from "../../../constants";
import { ChatLastMessage, chatPreviewText } from "./chatRow";
import RowSide from "./RowSide";
import onlineDot from "../../../assets/images/wordsnap/online.svg";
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
  const shortName = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`;

  const isOnline = user.status === STATUS_TYPES.ACTIVE;
  const unRead = Number(user.meta?.unRead || 0);
  const isSelectedChat = !!selectedChat && selectedChat === user.id;

  const lastMessage: ChatLastMessage | undefined = (user as any).lastMessage;
  const typing = typingLabel(useTyping(typingKey(false, user.id)), false);
  const subtitle = typing || chatPreviewText(lastMessage) || user.status || "Offline";

  return (
    <li
      className={classnames("chat-user-item chat-row ws-row-item", {
        active: isSelectedChat,
        "is-unread": unRead > 0,
      })}
    >
      <Link to="#" className="chat-row__link ws-row" onClick={() => onSelectChat(user.id)}>
        <span className="ws-row__avatar">
          {user.profileImage ? (
            <img src={user.profileImage} alt="" />
          ) : (
            <span className="ws-row__initials">{shortName.toUpperCase()}</span>
          )}
          {isOnline && <img src={onlineDot} alt="Online" className="ws-row__online" />}
        </span>
        <span className="ws-row__body">
          <span className="ws-row__name">{fullName}</span>
          <span className={classnames("ws-row__preview", { "is-typing": !!typing })}>{subtitle}</span>
        </span>
        <RowSide lastMessage={lastMessage} unRead={unRead} pinned={isFavourite} />
      </Link>

      {/* 3-dot context menu — only rendered when a favourite handler is provided */}
      {onToggleFavourite && (
        <UncontrolledDropdown className="chat-user-menu">
          <DropdownToggle
            tag="button"
            className="btn btn-ghost-secondary btn-icon btn-sm"
            onClick={e => e.stopPropagation()}
          >
            <i className="bx bx-dots-vertical-rounded" />
          </DropdownToggle>
          <DropdownMenu end>
            <DropdownItem
              onClick={e => {
                e.stopPropagation();
                onToggleFavourite(user.id);
              }}
            >
              <i
                className={classnames(
                  "me-2",
                  isFavourite ? "bx bxs-pin" : "bx bx-pin"
                )}
              />
              {isFavourite ? "Unpin chat" : "Pin chat"}
            </DropdownItem>
          </DropdownMenu>
        </UncontrolledDropdown>
      )}
    </li>
  );
};

export default ChatUser;
