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
interface ProfileImageProps {
  chatUserDetails: any;
  onCloseConversation: () => any;
  /** Channels only: people have no details panel. */
  onOpenUserDetails?: () => any;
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
            <h6 className="text-truncate mb-0 font-size-18">
              {onOpenUserDetails ? (
                <Link
                  to="#"
                  onClick={onOpenUserDetails}
                  className="user-profile-show text-reset"
                >
                  {fullName}
                </Link>
              ) : (
                <span className="text-reset">{fullName}</span>
              )}
            </h6>
            <p className="text-truncate text-muted mb-0">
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

const Search = () => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const toggle = () => setDropdownOpen(!dropdownOpen);

  return (
    <Dropdown isOpen={dropdownOpen} toggle={toggle}>
      <DropdownToggle
        color="none"
        className="btn nav-btn dropdown-toggle"
        type="button"
      >
        <i className="bx bx-search"></i>
      </DropdownToggle>
      <DropdownMenu className="dropdown-menu p-0 dropdown-menu-end dropdown-menu-lg">
        <div className="search-box p-2">
          <Input type="text" className="form-control" placeholder="Search.." />
        </div>
      </DropdownMenu>
    </Dropdown>
  );
};
interface MoreProps {
  onOpenUserDetails?: () => void;
  onOpenPinnedTab: () => void;
  onDelete: () => void;
  isArchive: boolean;
  onToggleArchive: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}
const More = ({
  onOpenUserDetails,
  onOpenPinnedTab,
  onDelete,
  isArchive,
  onToggleArchive,
  isMuted,
  onToggleMute,
}: MoreProps) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const toggle = () => setDropdownOpen(!dropdownOpen);
  const closeMenu = () => setDropdownOpen(false);

  return (
    <Dropdown isOpen={dropdownOpen} toggle={toggle}>
      <DropdownToggle color="none" className="btn nav-btn" type="button">
        <i className="bx bx-dots-vertical-rounded"></i>
      </DropdownToggle>
      <DropdownMenu className="dropdown-menu-end">
        {onOpenUserDetails && (
          <DropdownItem
            className="d-flex justify-content-between align-items-center d-lg-none user-profile-show"
            to="#"
            onClick={onOpenUserDetails}
          >
            Channel info <i className="bx bx-info-circle text-muted"></i>
          </DropdownItem>
        )}
        <DropdownItem
          className="d-flex justify-content-between align-items-center d-lg-none"
          to="#"
          onClick={onOpenPinnedTab}
        >
          Pinned Messages <i className="ri-pushpin-line text-muted"></i>
        </DropdownItem>
        <DropdownItem
          className="d-flex justify-content-between align-items-center"
          to="#"
          onClick={() => {
            onToggleArchive();
            closeMenu();
          }}
        >
          {isArchive ? (
            <>
              Unarchive <i className="bx bx-archive-out text-muted"></i>
            </>
          ) : (
            <>
              Archive <i className="bx bx-archive text-muted"></i>
            </>
          )}
        </DropdownItem>
        <DropdownItem
          className="d-flex justify-content-between align-items-center"
          to="#"
          onClick={() => {
            onToggleMute();
            closeMenu();
          }}
        >
          {isMuted ? (
            <>
              Unmute <i className="bx bx-microphone text-muted"></i>
            </>
          ) : (
            <>
              Mute <i className="bx bx-microphone-off text-muted"></i>
            </>
          )}
        </DropdownItem>
        <DropdownItem
          className="d-flex justify-content-between align-items-center"
          to="#"
          onClick={() => {
            onDelete();
            closeMenu();
          }}
        >
          Delete <i className="bx bx-trash text-muted"></i>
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
            onOpenUserDetails={isChannel ? onOpenUserDetails : undefined}
            isChannel={isChannel}
          />
        </div>
        <div className="flex-shrink-0">
          <ul className="list-inline user-chat-nav text-end mb-0">
            <li className="list-inline-item d-none d-lg-inline-block">
              <Search />
            </li>

            {!isChannel && (
              <>
                <li className="list-inline-item me-0 me-lg-2 ms-0">
                  <Button
                    type="button"
                    color="none"
                    className="btn nav-btn"
                    onClick={onOpenAudio}
                    aria-label="Audio call"
                  >
                    <i className="bx bxs-phone-call"></i>
                  </Button>
                </li>

                <li className="list-inline-item me-0 me-lg-2 ms-0">
                  <Button
                    type="button"
                    color="none"
                    className="btn nav-btn"
                    onClick={onOpenVideo}
                    aria-label="Video call"
                  >
                    <i className="bx bx-video"></i>
                  </Button>
                </li>
              </>
            )}

            {isChannel && (
              <li className="list-inline-item me-0 me-lg-2 ms-0">
                <Button
                  type="button"
                  color="none"
                  className="btn nav-btn"
                  onClick={onOpenGroupVideo}
                  aria-label="Group video call"
                  title="Group video call"
                >
                  <i className="bx bx-video"></i>
                </Button>
              </li>
            )}

            {isChannel && (
              <li className="list-inline-item d-none d-lg-inline-block me-2 ms-0">
                <button
                  onClick={onOpenUserDetails}
                  type="button"
                  className="btn nav-btn user-profile-show"
                  title="Channel info"
                >
                  <i className="bx bxs-info-circle"></i>
                </button>
              </li>
            )}

            <li className="list-inline-item d-none d-lg-inline-block me-2 ms-0">
              <Button
                type="button"
                color="none"
                className="btn nav-btn"
                onClick={onOpenPinnedTab}
                title={
                  pinnedMessages.length > 0
                    ? `Pinned in this chat (${pinnedMessages.length})`
                    : "Pinned messages"
                }
              >
                <i className="ri-pushpin-fill"></i>
              </Button>
            </li>

            <li className="list-inline-item me-0 ms-0">
              <More
                onOpenUserDetails={isChannel ? onOpenUserDetails : undefined}
                onOpenPinnedTab={onOpenPinnedTab}
                onDelete={onDelete}
                isArchive={chatUserDetails.isArchived}
                onToggleArchive={onToggleArchive}
                isMuted={isMuted}
                onToggleMute={onToggleMute}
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
