import React, { useEffect, useState } from "react";
import {
  Dropdown,
  DropdownToggle,
  DropdownMenu,
  DropdownItem,
} from "reactstrap";
import { Link } from "react-router-dom";
import classnames from "classnames";
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  ChevronLeft,
  ChevronDown,
  Ellipsis,
  Hash,
  Info,
  Phone,
  Pin,
  Search,
  Trash2,
  Video,
  X,
} from "lucide-react";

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
  const fullName = isChannel
    ? chatUserDetails.name
    : `${chatUserDetails.firstName || ""} ${chatUserDetails.lastName || ""}`.trim() || "-";
  const initials = `${chatUserDetails.firstName?.charAt(0) || ""}${chatUserDetails.lastName?.charAt(0) || ""}`;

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
        <ChevronLeft size={20} />
      </Link>
      <button type="button" className={classnames("om-chat-who__avatar user-profile-show", { "is-channel": isChannel })} onClick={onOpenUserDetails} aria-label={`Details for ${fullName}`}>
        {chatUserDetails.profileImage ? (
          <img src={chatUserDetails.profileImage} alt="" />
        ) : isChannel ? (
          <Hash size={16} aria-hidden />
        ) : (
          initials || "?"
        )}
      </button>
      <div className="om-chat-who__text">
        <h6 className="om-chat-who__line">
          <Link to="#" onClick={onOpenUserDetails} className="om-chat-who__name user-profile-show">
            {fullName}
          </Link>
          {role && <span className="om-chat-who__role">{role}</span>}
        </h6>
        <p className={classnames("om-chat-who__status", { "is-typing": !!typing, "is-online": isOnline })}>
          {typing ? (
            <span className="user-chat-typing">
              <TypingDots />
              {typing}
            </span>
          ) : isChannel ? (
            <span>{members} {members === 1 ? "member" : "members"}</span>
          ) : (
            <>
              <i className="om-presence" aria-hidden />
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
      <DropdownToggle tag="button" type="button" className="om-head-btn" aria-label="More options">
        <Ellipsis size={16} />
      </DropdownToggle>
      <DropdownMenu end className="app-menu">
        <DropdownItem className="app-menu__item" onClick={onVideoCall}>
          <Video size={15} />
          {isChannel ? "Group video call" : "Video call"}
        </DropdownItem>
        <DropdownItem divider />
        <DropdownItem className="app-menu__item user-profile-show" onClick={onOpenUserDetails}>
          <Info size={15} />
          {isChannel ? "Channel info" : "Contact info"}
        </DropdownItem>
        <DropdownItem className="app-menu__item" onClick={onOpenPinnedTab}>
          <Pin size={15} />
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
          {isArchive ? <ArchiveRestore size={15} /> : <Archive size={15} />}
          {isArchive ? "Unarchive chat" : "Archive chat"}
        </DropdownItem>
        <DropdownItem
          className="app-menu__item"
          onClick={() => {
            onToggleMute();
            closeMenu();
          }}
        >
          {isMuted ? <Bell size={15} /> : <BellOff size={15} />}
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
          <Trash2 size={15} />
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
      document.querySelectorAll<HTMLElement>("#chat-conversation-list .om-msg__text"),
    )
      .filter(el => (el.textContent || "").toLowerCase().includes(q))
      .reverse();
    if (!hits.length) {
      setFindStatus("No results");
      return;
    }
    findIndex.current = (findIndex.current + 1) % hits.length;
    const hit = hits[findIndex.current];
    hit.closest(".om-msg__row")?.classList.add("om-find-hit");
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
              <Search size={14} aria-hidden />
              <input
                type="search"
                autoFocus
                placeholder="Find in chat…"
                value={findText}
                onChange={e => {
                  setFindText(e.target.value);
                  setFindStatus("");
                  findIndex.current = -1;
                }}
                onKeyDown={e => e.key === "Escape" && onCloseFind()}
                aria-label="Find in this chat"
              />
              <span className="om-find__count" aria-live="polite">
                {findStatus}
              </span>
              <button type="submit" disabled={!findText.trim()} title="Next result" aria-label="Next result">
                <ChevronDown size={14} />
              </button>
              <button type="button" onClick={onCloseFind} title="Close" aria-label="Close search">
                <X size={14} />
              </button>
            </form>
          )}
          <button
            type="button"
            className="om-head-btn"
            onClick={isChannel ? onOpenGroupVideo : onOpenAudio}
            aria-label={isChannel ? "Group call" : "Audio call"}
            title={isChannel ? "Group call" : "Audio call"}
          >
            <Phone size={16} />
          </button>
          <button
            type="button"
            className={classnames("om-head-btn", { "is-active": isFinding })}
            onClick={() => (isFinding ? onCloseFind() : setIsFinding(true))}
            aria-label="Find in chat"
            aria-pressed={isFinding}
            title="Find in chat"
          >
            <Search size={16} />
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
