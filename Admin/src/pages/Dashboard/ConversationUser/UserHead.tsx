import React, { useEffect, useState } from "react";
import {
  Dropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem,
  Input,
  Button,
  UncontrolledTooltip,
} from "reactstrap";
import { Link } from "react-router-dom";
import classnames from "classnames";

// hooks
import { useRedux } from "../../../hooks/index";

// components
import AudioCallModal from "../../../components/AudioCallModal";
import VideoCallModal from "../../../components/VideoCallModal";
import GroupVideoCallModal from "../../../components/GroupVideoCallModal";
import AddPinnedTabModal from "../../../components/AddPinnedTabModal";

import { MessagesTypes } from "../../../data/messages";

// actions
import { changeSelectedChat } from "../../../redux/actions";

// constants
import { STATUS_TYPES } from "../../../constants";
import { typingKey, typingLabel, useTyping } from "../../../helpers/typingStore";
import TypingDots from "../../../components/TypingDots";

// Figma: WordSnap - Message Dashboard, chat header (node 22:1233).
// Figma: Omega - HR Chat Dashboard, chat header (228:2060).
import callIcon from "../../../assets/images/omega/head-call.svg";
import searchIcon from "../../../assets/images/omega/head-search.svg";
import kebabIcon from "../../../assets/images/omega/head-kebab.svg";
import onlineDot from "../../../assets/images/omega/head-online.svg";
import groupAvatar from "../../../assets/images/omega/group-avatar.svg";

const STATUS_LABELS: Record<string, string> = {
  [STATUS_TYPES.ACTIVE]: "Online",
  [STATUS_TYPES.AWAY]: "Away",
  [STATUS_TYPES.DO_NOT_DISTURB]: "Do not disturb",
};
interface ProfileImageProps {
  chatUserDetails: any;
  onCloseConversation: () => any;
  onOpenUserDetails: () => any;
  isChannel: boolean;
}
const ProfileImage = ({
  chatUserDetails,
  onCloseConversation,
  onOpenUserDetails,
  isChannel,
}: ProfileImageProps) => {
  // const fullName = !isChannel
  //   ? chatUserDetails.firstName
  //     ? `${chatUserDetails.firstName} ${chatUserDetails.lastName}`
  //     : "-"
  //   : chatUserDetails.name;
  const fullName = !isChannel 
  ? 
  chatUserDetails.firstName ? `${chatUserDetails.firstName} ${chatUserDetails.lastName}` : "-"
  : 
  chatUserDetails.name;
  const shortName = !isChannel
  ? chatUserDetails.firstName
  ? `${chatUserDetails.firstName.charAt(
    0
    )}${chatUserDetails.lastName.charAt(0)}`
    : "-"
    : "#";

  const colors = [
    "bg-primary",
    "bg-danger",
    "bg-info",
    "bg-warning",
    "bg-secondary",
    "bg-pink",
    "bg-purple",
  ];
  const [color] = useState(Math.floor(Math.random() * colors.length));

  const isOnline =
    chatUserDetails.status && chatUserDetails.status === STATUS_TYPES.ACTIVE;

  const members = (chatUserDetails.members || []).length;
  const typing = typingLabel(
    useTyping(chatUserDetails.id != null ? typingKey(isChannel, chatUserDetails.id) : null),
    isChannel,
  );
  const role = !isChannel ? chatUserDetails.about : chatUserDetails.description;
  const statusLabel = STATUS_LABELS[chatUserDetails.status] || "Offline";
  return (
    <div className="om-chat-who">
      <Link
        to="#"
        onClick={onCloseConversation}
        className="user-chat-back d-lg-none"
        aria-label="Back to chats"
      >
        <i className="bx bx-chevron-left align-middle"></i>
      </Link>
      <button type="button" className="om-chat-who__avatar user-profile-show" onClick={onOpenUserDetails} aria-label={`Details for ${fullName}`}>
        {chatUserDetails.profileImage ? (
          <img src={chatUserDetails.profileImage} alt="" />
        ) : isChannel ? (
          <img src={groupAvatar} alt="" />
        ) : (
          <span className={classnames("om-chat-who__initials", colors[color])}>{shortName}</span>
        )}
      </button>
      <div className="om-chat-who__text">
        <h6 className="om-chat-who__line">
          <Link to="#" onClick={onOpenUserDetails} className="om-chat-who__name user-profile-show">
            {fullName}
          </Link>
          {role && <span className="om-chat-who__role">~ {role}</span>}
        </h6>
        <p className={classnames("om-chat-who__status", { "is-typing": !!typing, "is-online": isOnline })}>
          {typing ? (
            <span className="user-chat-typing">
              <TypingDots />
              {typing}
            </span>
          ) : isChannel ? (
            <span>{members} members</span>
          ) : (
            <>
              {isOnline && <img src={onlineDot} alt="" width={4} height={4} />}
              <span>{statusLabel}</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
};

interface MoreProps {
  onOpenUserDetails: () => void;
  onOpenPinnedTab: () => void;
  pinnedCount: number;
  onDelete: () => void;
  isArchive: boolean;
  onToggleArchive: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isChannel: boolean;
  onVideoCall: () => void;
}
const More = ({
  onOpenUserDetails,
  onOpenPinnedTab,
  pinnedCount,
  onDelete,
  isArchive,
  onToggleArchive,
  isMuted,
  onToggleMute,
  isChannel,
  onVideoCall,
}: MoreProps) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const toggle = () => setDropdownOpen(!dropdownOpen);
  const closeMenu = () => setDropdownOpen(false);

  return (
    <Dropdown isOpen={dropdownOpen} toggle={toggle}>
      <DropdownToggle tag="button" type="button" className="om-head-btn om-head-btn--kebab" aria-label="More options">
        <img src={kebabIcon} alt="" width={2.9} height={13.9} />
      </DropdownToggle>
      <DropdownMenu end className="app-menu">
        <DropdownItem className="app-menu__item" onClick={onVideoCall}>
          <i className="bx bx-video"></i>
          {isChannel ? "Group video call" : "Video call"}
        </DropdownItem>
        <DropdownItem divider />
        <DropdownItem className="app-menu__item user-profile-show" onClick={onOpenUserDetails}>
          <i className={isChannel ? "bx bx-info-circle" : "bx bx-user-circle"}></i>
          {isChannel ? "Channel info" : "Contact info"}
        </DropdownItem>
        <DropdownItem className="app-menu__item" onClick={onOpenPinnedTab}>
          <i className="bx bx-pin"></i>
          Pinned messages
          {pinnedCount > 0 && <span className="app-menu__count">{pinnedCount}</span>}
        </DropdownItem>
        <DropdownItem divider />
        <DropdownItem
          className="app-menu__item"
          onClick={() => {
            onToggleArchive();
            closeMenu();
          }}
        >
          <i className={isArchive ? "bx bx-archive-out" : "bx bx-archive"}></i>
          {isArchive ? "Unarchive chat" : "Archive chat"}
        </DropdownItem>
        <DropdownItem
          className="app-menu__item"
          onClick={() => {
            onToggleMute();
            closeMenu();
          }}
        >
          <i className={isMuted ? "bx bx-bell" : "bx bx-bell-off"}></i>
          {isMuted ? "Unmute notifications" : "Mute notifications"}
        </DropdownItem>
        <DropdownItem divider />
        <DropdownItem
          className="app-menu__item app-menu__item--danger"
          onClick={() => {
            onDelete();
            closeMenu();
          }}
        >
          <i className="bx bx-trash"></i>
          Delete chat
        </DropdownItem>
      </DropdownMenu>
    </Dropdown>
  );
};

interface UserHeadProps {
  chatUserDetails: any;
  currentUser: any;
  pinnedMessages: MessagesTypes[];
  onTogglePinMessage: (messageId: string | number) => void;
  onOpenUserDetails: () => void;
  onDelete: () => void;
  isChannel: boolean;
  onToggleArchive: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}
const UserHead = ({
  chatUserDetails,
  currentUser,
  pinnedMessages,
  onTogglePinMessage,
  onOpenUserDetails,
  onDelete,
  isChannel,
  onToggleArchive,
  isMuted,
  onToggleMute,
}: UserHeadProps) => {
  // global store
  const { dispatch } = useRedux();
  /*
    video call modal
    */
  const [isOpenVideoModal, setIsOpenVideoModal] = useState<boolean>(false);
  const onOpenVideo = () => {
    setIsOpenVideoModal(true);
  };
  const onCloseVideo = () => {
    setIsOpenVideoModal(false);
  };

  const [isOpenGroupVideoModal, setIsOpenGroupVideoModal] = useState<boolean>(false);
  const onOpenGroupVideo = () => setIsOpenGroupVideoModal(true);
  const onCloseGroupVideo = () => setIsOpenGroupVideoModal(false);

  /*
        audio call modal
    */
  const [isOpenAudioModal, setIsOpenAudioModal] = useState<boolean>(false);
  const onOpenAudio = () => {
    setIsOpenAudioModal(true);
  };
  const onCloseAudio = () => {
    setIsOpenAudioModal(false);
  };

  /*
  pinned tab modal
  */
  const [isOpenPinnedTabModal, setIsOpenPinnedTabModal] =
    useState<boolean>(false);
  const onOpenPinnedTab = () => {
    setIsOpenPinnedTabModal(true);
  };
  const onClosePinnedTab = () => {
    setIsOpenPinnedTabModal(false);
  };

  /*
  mobile menu chat conversation close
  */
  const onCloseConversation = () => {
    dispatch(changeSelectedChat(null));
  };

  /*
  find in chat: jumps between messages that contain the text, newest first
  */
  const [isFinding, setIsFinding] = useState(false);
  const [findText, setFindText] = useState("");
  const [findStatus, setFindStatus] = useState("");
  const findIndex = React.useRef(-1);
  const clearHighlight = () =>
    document.querySelectorAll(".om-find-hit").forEach(el => el.classList.remove("om-find-hit"));
  const onFindNext = () => {
    const q = findText.trim().toLowerCase();
    clearHighlight();
    if (!q) return;
    const hits = Array.from(
      document.querySelectorAll<HTMLElement>("#chat-conversation-list .ctext-content"),
    )
      .filter(el => (el.textContent || "").toLowerCase().includes(q))
      .reverse();
    if (!hits.length) {
      setFindStatus("No results");
      return;
    }
    findIndex.current = (findIndex.current + 1) % hits.length;
    const hit = hits[findIndex.current];
    hit.closest(".ctext-wrap-content")?.classList.add("om-find-hit");
    hit.scrollIntoView({ block: "center", behavior: "smooth" });
    setFindStatus(`${findIndex.current + 1} of ${hits.length}`);
  };
  const onCloseFind = () => {
    clearHighlight();
    setIsFinding(false);
    setFindText("");
    setFindStatus("");
    findIndex.current = -1;
  };
  // A different chat: start over.
  useEffect(() => {
    onCloseFind();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatUserDetails.id]);

  return (
    <div className="user-chat-topbar om-chat-head">
      <div className="om-chat-head__row">
        <ProfileImage
          chatUserDetails={chatUserDetails}
          onCloseConversation={onCloseConversation}
          onOpenUserDetails={onOpenUserDetails}
          isChannel={isChannel}
        />
        <div className="om-chat-head__actions">
          {isFinding && (
            <form
              className="om-find"
              role="search"
              onSubmit={e => {
                e.preventDefault();
                onFindNext();
              }}
            >
              <Input
                type="search"
                bsSize="sm"
                autoFocus
                placeholder="Find in chat"
                value={findText}
                onChange={e => {
                  setFindText(e.target.value);
                  findIndex.current = -1;
                }}
                onKeyDown={e => e.key === "Escape" && onCloseFind()}
                aria-label="Find in this chat"
              />
              <span className="om-find__count" aria-live="polite">
                {findText ? findStatus : ""}
              </span>
            </form>
          )}
          <button
            type="button"
            className="om-head-btn"
            onClick={isChannel ? onOpenGroupVideo : onOpenAudio}
            aria-label={isChannel ? "Group call" : "Audio call"}
            title={isChannel ? "Group call" : "Audio call"}
          >
            <img src={callIcon} alt="" width={18} height={18} />
          </button>
          <button
            type="button"
            className={classnames("om-head-btn", { "is-active": isFinding })}
            onClick={() => (isFinding ? onCloseFind() : setIsFinding(true))}
            aria-label="Find in chat"
            aria-pressed={isFinding}
            title="Find in chat"
          >
            <img src={searchIcon} alt="" width={18} height={18} />
          </button>
          <More
            onOpenUserDetails={onOpenUserDetails}
            onOpenPinnedTab={onOpenPinnedTab}
            pinnedCount={pinnedMessages.length}
            onDelete={onDelete}
            isArchive={chatUserDetails.isArchived}
            onToggleArchive={onToggleArchive}
            isMuted={isMuted}
            onToggleMute={onToggleMute}
            isChannel={isChannel}
            onVideoCall={isChannel ? onOpenGroupVideo : onOpenVideo}
          />
        </div>
      </div>
      {isOpenAudioModal && (
        <AudioCallModal
          isOpen={isOpenAudioModal}
          onClose={onCloseAudio}
          user={chatUserDetails}
        />
      )}
      {isOpenVideoModal && (
        <VideoCallModal
          isOpen={isOpenVideoModal}
          onClose={onCloseVideo}
          user={chatUserDetails}
          currentUser={currentUser}
          direction="outgoing"
        />
      )}
      {isOpenGroupVideoModal && (
        <GroupVideoCallModal
          isOpen={isOpenGroupVideoModal}
          onClose={onCloseGroupVideo}
          channel={chatUserDetails}
          currentUser={currentUser}
          direction="outgoing"
        />
      )}
      {isOpenPinnedTabModal && (
        <AddPinnedTabModal
          isOpen={isOpenPinnedTabModal}
          onClose={onClosePinnedTab}
          pinnedMessages={pinnedMessages}
          onTogglePin={onTogglePinMessage}
        />
      )}
    </div>
  );
};

export default UserHead;
