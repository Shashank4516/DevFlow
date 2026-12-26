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
import onlineDot from "../../../assets/images/omega/online.svg";
import onlineDotSelected from "../../../assets/images/omega/online-selected.svg";
import pinIcon from "../../../assets/images/omega/pin.svg";
import moreIcon from "../../../assets/images/omega/more-horizontal.svg";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";
import TypingDots from "../../../components/TypingDots";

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
  const role: string = (user as any).about || "";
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
          {isOnline && (
            <img
              src={isSelectedChat ? onlineDotSelected : onlineDot}
              alt="Online"
              width={8}
              height={8}
              className="ws-row__online"
            />
          )}
        </span>
        <span className="ws-row__body">
          <span className="om-row__title">
            <span className="ws-row__name">{fullName}</span>
            {role && <span className="om-row__role">~ {role}</span>}
            {isFavourite && <img src={pinIcon} alt="Pinned" width={12} height={12} className="om-row__pin" />}
          </span>
          <span className={classnames("ws-row__preview", { "is-typing": !!typing })}>
            {typing && <TypingDots />}
            {subtitle}
          </span>
        </span>
        <RowSide lastMessage={lastMessage} unRead={unRead} />
      </Link>

      {/* 3-dot context menu — only rendered when a favourite handler is provided */}
      {onToggleFavourite && (
        <UncontrolledDropdown className="chat-user-menu">
          <DropdownToggle
            tag="button"
            type="button"
            className="om-row-menu"
            aria-label={`Options for ${fullName}`}
            onClick={e => e.stopPropagation()}
          >
            <img src={moreIcon} alt="" width={14} height={14} />
          </DropdownToggle>
          <DropdownMenu end className="app-menu">
            <DropdownItem
              className="app-menu__item"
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
