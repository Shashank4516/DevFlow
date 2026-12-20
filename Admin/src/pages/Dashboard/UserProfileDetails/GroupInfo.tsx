import React, { useMemo, useState } from "react";
import classnames from "classnames";
import { createSelector } from "reselect";

import { useProfile, useRedux } from "../../../hooks";
import {
  changeSelectedChat,
  getChatUserConversations,
  getChatUserDetails,
  readConversation,
  setChatUserDetails,
  toggleUserDetailsTab,
} from "../../../redux/actions";
import { STATUS_TYPES } from "../../../constants";

import AppSimpleBar from "../../../components/AppSimpleBar";
import AudioCallModal from "../../../components/AudioCallModal";
import { AvatarStack, DetailCard, DetailRow, MediaCard } from "./DetailCards";

interface GroupInfoProps {
  chatUserDetails: any;
}

/** The side panel for a channel. Figma: WordSnap - Message Dashboard, 22:3320 and 22:3364. */
const GroupInfo = ({ chatUserDetails }: GroupInfoProps) => {
  const { dispatch, useAppSelector } = useRedux();
  const { userProfile } = useProfile();

  const chatData = createSelector(
    (state: any) => state.Chats,
    chats => ({
      directMessages: chats.directMessages,
      favourites: chats.favourites,
      archiveContacts: chats.archiveContacts,
      chatUserConversations: chats.chatUserConversations,
    }),
  );
  const { directMessages, favourites, archiveContacts, chatUserConversations } =
    useAppSelector(chatData);

  const [showMembers, setShowMembers] = useState(false);
  const [callingMember, setCallingMember] = useState<any>(null);

  const allMembers: any[] = chatUserDetails.members || [];
  const myId = String(userProfile?.id ?? userProfile?.uid ?? "");

  // The channel API only returns names, so photos and presence come from my friends list.
  const friendsById = useMemo(() => {
    const byId = new Map<string, any>();
    [...(directMessages || []), ...(favourites || []), ...(archiveContacts || [])].forEach(
      (friend: any) => byId.set(String(friend.id), friend),
    );
    return byId;
  }, [directMessages, favourites, archiveContacts]);

  const members = allMembers.map(member => {
    const friend = friendsById.get(String(member.id));
    const isOnline = (member.status ?? friend?.status) === STATUS_TYPES.ACTIVE;
    const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || "Member";
    return {
      ...member,
      friend,
      name,
      isMe: String(member.id) === myId,
      isOnline,
      photo: member.profileImage || friend?.profileImage,
      presence: isOnline ? "Online" : member.lastSeenText || "Offline",
    };
  });
  // Faces first, so the stack shows photos when there are any.
  const stack = [...members].sort((a, b) => Number(!!b.photo) - Number(!!a.photo));

  const onClose = () => dispatch(toggleUserDetailsTab(false));

  const onOpenChat = (member: any) => {
    if (member.friend) dispatch(setChatUserDetails(member.friend));
    else dispatch(getChatUserDetails(member.id));
    dispatch(readConversation(member.id));
    dispatch(getChatUserConversations(member.id));
    dispatch(changeSelectedChat(member.id));
    onClose();
  };

  const name = chatUserDetails.name || "Channel";

  return (
    <AppSimpleBar className="ws-detail-panel">
      <div className="ws-detail-panel__inner">
        <DetailCard
          title="Detail group"
          onClose={onClose}
          name={name}
          avatar={
            chatUserDetails.profileImage ? (
              <img src={chatUserDetails.profileImage} alt="" />
            ) : (
              <span className="ws-detail-card__initials is-channel">#</span>
            )
          }
        >
          <DetailRow label="Descriptions" stacked>
            <p className="ws-detail-row__text">{chatUserDetails.description || "No description yet."}</p>
          </DetailRow>
          {chatUserDetails.link && (
            <DetailRow label="Link group">
              <a href={chatUserDetails.link} target="_blank" rel="noreferrer" className="ws-detail-row__link">
                {chatUserDetails.link.replace(/^https?:\/\//, "")}
              </a>
            </DetailRow>
          )}
          <DetailRow label="Member">
            <AvatarStack
              people={stack}
              total={members.length}
              expanded={showMembers}
              onClick={() => setShowMembers(open => !open)}
            />
          </DetailRow>
          {showMembers && (
            <ul className="ws-member-list">
              {members.map(member => (
                <li key={member.id} className="ws-member-list__item">
                  <span className="ws-member-list__avatar">
                    {member.photo ? <img src={member.photo} alt="" /> : member.name.charAt(0).toUpperCase()}
                    <span className={classnames("ws-member-list__dot", { "is-online": member.isOnline })} />
                  </span>
                  <span className="ws-member-list__text">
                    <span className="ws-member-list__name">
                      {member.name}
                      {member.isMe && " (You)"}
                    </span>
                    <span className="ws-member-list__presence">{member.presence}</span>
                  </span>
                  {!member.isMe && (
                    <span className="ws-member-list__actions">
                      <button
                        type="button"
                        className="ws-member-list__btn"
                        aria-label={`Call ${member.firstName}`}
                        onClick={() => setCallingMember(member)}
                      >
                        <i className="bx bx-phone" />
                      </button>
                      <button
                        type="button"
                        className="ws-member-list__btn"
                        aria-label={`Message ${member.firstName}`}
                        onClick={() => onOpenChat(member)}
                      >
                        <i className="bx bx-message-rounded" />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </DetailCard>

        <MediaCard messages={chatUserConversations?.messages || []} onClose={onClose} />
      </div>

      {callingMember && (
        <AudioCallModal
          isOpen={!!callingMember}
          onClose={() => setCallingMember(null)}
          user={callingMember}
        />
      )}
    </AppSimpleBar>
  );
};

export default GroupInfo;
