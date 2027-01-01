import React, { useMemo, useState } from "react";
import { createSelector } from "reselect";
import { MessageSquare, Video } from "lucide-react";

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
import GroupBot from "../../../components/GroupBot";
import StatusBot, { statusLook } from "../../../components/StatusBot";
import VideoCallModal from "../../../components/VideoCallModal";
import { DetailHeader, DetailProfile, DetailSection, InfoRow, MediaSection, PinnedList } from "./DetailCards";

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
    const status = member.status ?? friend?.status;
    const seen = member.lastSeenText === "Online" ? "" : member.lastSeenText;
    const name = [member.firstName, member.lastName].filter(Boolean).join(" ") || "Member";
    return {
      ...member,
      friend,
      name,
      isMe: String(member.id) === myId,
      status,
      photo: member.profileImage || friend?.profileImage,
      presence: (status === STATUS_TYPES.AWAY && seen) || statusLook(status).label,
    };
  });
  const messages: any[] = chatUserConversations?.messages || [];
  const pinned = messages.filter((m: any) => m.isPinned);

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
    <div className="om-detail">
      <DetailHeader onClose={onClose} />
      <AppSimpleBar className="ws-detail-panel om-detail__scroll">
        <DetailProfile
          name={name}
          subtitle={`Group · ${members.length} member${members.length === 1 ? "" : "s"}`}
          avatar={
            chatUserDetails.profileImage ? (
              <img src={chatUserDetails.profileImage} alt="" />
            ) : (
              <GroupBot id={chatUserDetails.id} />
            )
          }
        />

        <DetailSection title="Group detail" defaultOpen>
          <InfoRow icon={<i className="bx bx-info-circle" />} label="Description">
            {chatUserDetails.description || "No description yet."}
          </InfoRow>
          {chatUserDetails.link && (
            <InfoRow icon={<i className="bx bx-link" />} label="Link" tone="link" copy={chatUserDetails.link}>
              <a href={chatUserDetails.link} target="_blank" rel="noreferrer">
                {chatUserDetails.link.replace(/^https?:\/\//, "")}
              </a>
            </InfoRow>
          )}
        </DetailSection>

        <DetailSection title="Members" count={members.length}>
          <ul className="ws-member-list om-member-list">
            {members.map(member => (
              <li key={member.id} className="ws-member-list__item">
                <span className="ws-member-list__avatar">
                  {member.photo ? <img src={member.photo} alt="" /> : member.name.charAt(0).toUpperCase()}
                  <StatusBot status={member.status} isDecorative />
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
                      aria-label={`Video call ${member.firstName}`}
                      title="Video call"
                      onClick={() => setCallingMember({ ...member, profileImage: member.photo })}
                    >
                      <Video size={16} />
                    </button>
                    <button
                      type="button"
                      className="ws-member-list__btn"
                      aria-label={`Message ${member.firstName}`}
                      title="Message"
                      onClick={() => onOpenChat(member)}
                    >
                      <MessageSquare size={15} />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </DetailSection>

        <DetailSection title="Pinned messages" count={pinned.length}>
          <PinnedList messages={pinned} />
        </DetailSection>

        <MediaSection messages={messages} />
      </AppSimpleBar>

      {callingMember && (
        <VideoCallModal
          isOpen={!!callingMember}
          onClose={() => setCallingMember(null)}
          user={callingMember}
          currentUser={userProfile}
          direction="outgoing"
        />
      )}
    </div>
  );
};

export default GroupInfo;
