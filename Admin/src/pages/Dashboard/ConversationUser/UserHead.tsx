import React, { useState } from "react";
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

// Figma: WordSnap - Message Dashboard, chat header (node 22:1233).
import videoPlusIcon from "../../../assets/images/wordsnap/video-plus.svg";
import phoneIcon from "../../../assets/images/wordsnap/phone.svg";
import dotsIcon from "../../../assets/images/wordsnap/dots-header.svg";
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
  return (
    <div className="d-flex align-items-center">
      <div className="flex-shrink-0 d-block d-lg-none me-1">
        <Link
          to="#"
          onClick={onCloseConversation}
          className="user-chat-back"
          aria-label="Back to chats"
        >
          <i className="bx bx-chevron-left align-middle"></i>
        </Link>
      </div>
      <div className="flex-grow-1 overflow-hidden">
        <div className="d-flex align-items-center">
          <div
            className={classnames(
              "flex-shrink-0",
              "chat-user-img",
              "align-self-center",
              "me-3",
              "ms-0",
              { online: isOnline }
            )}
          >
            {chatUserDetails.profileImage ? (
              <>
                <img
                  src={chatUserDetails.profileImage}
                  className="rounded-circle avatar-sm"
                  alt=""
                />
                <span
                  className={classnames(
                    "user-status",
                    {
                      "bg-success":
                        chatUserDetails.status === STATUS_TYPES.ACTIVE,
                    },
                    {
                      "bg-warning":
                        chatUserDetails.status === STATUS_TYPES.AWAY,
                    },
                    {
                      "bg-danger":
                        chatUserDetails.status === STATUS_TYPES.DO_NOT_DISTURB,
                    }
                  )}
                ></span>
              </>
            ) : (
              <div className="avatar-sm align-self-center">
                <span
                  className={classnames(
                    "avatar-title",
                    "rounded-circle",
                    "text-uppercase",
                    "text-white",
                    isChannel ? "imsg-channel-avatar" : colors[color]
                  )}
                >
                  <span className="username"> {shortName}</span>
                  <span className="user-status"></span>
                </span>
              </div>
            )}
          </div>
          <div className="flex-grow-1 overflow-hidden">
            <h6 className="text-truncate mb-0 ws-head-name">
              <Link
                to="#"
                onClick={onOpenUserDetails}
                className="user-profile-show text-reset"
              >
                {fullName}
              </Link>
            </h6>
            <p className={classnames("text-truncate mb-0 ws-head-status", { "is-typing": !!typing })}>
              {typing ? (
                <small className="user-chat-typing">{typing}</small>
              ) : isChannel ? (
                <small>{members} Members</small>
              ) : (
                <small>{chatUserDetails.status}</small>
              )}
            </p>
          </div>
        </div>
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
}: MoreProps) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const toggle = () => setDropdownOpen(!dropdownOpen);
  const closeMenu = () => setDropdownOpen(false);

  return (
    <Dropdown isOpen={dropdownOpen} toggle={toggle}>
      <DropdownToggle tag="button" type="button" className="ws-icon-btn" aria-label="More options">
        <img src={dotsIcon} alt="" width={24} height={24} />
      </DropdownToggle>
      <DropdownMenu end className="app-menu">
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

  return (
    <div className="p-3 p-lg-4 user-chat-topbar">
      <div className="d-flex align-items-center gap-2">
        <div className="flex-grow-1 overflow-hidden">
          <ProfileImage
            chatUserDetails={chatUserDetails}
            onCloseConversation={onCloseConversation}
            onOpenUserDetails={onOpenUserDetails}
            isChannel={isChannel}
          />
        </div>
        <div className="flex-shrink-0">
          <ul className="list-inline user-chat-nav ws-head-actions text-end mb-0">
            <li className="list-inline-item">
              <button
                type="button"
                className="ws-icon-btn"
                onClick={isChannel ? onOpenGroupVideo : onOpenVideo}
                aria-label={isChannel ? "Group video call" : "Video call"}
                title={isChannel ? "Group video call" : "Video call"}
              >
                <img src={videoPlusIcon} alt="" width={24} height={24} />
              </button>
            </li>
            {!isChannel && (
              <li className="list-inline-item">
                <button
                  type="button"
                  className="ws-icon-btn"
                  onClick={onOpenAudio}
                  aria-label="Audio call"
                  title="Audio call"
                >
                  <img src={phoneIcon} alt="" width={24} height={24} />
                </button>
              </li>
            )}
            <li className="list-inline-item">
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
              />
            </li>
          </ul>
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
