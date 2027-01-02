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
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import { DetailHeader, DetailProfile, DetailSection, Fact, PinnedList, SharedSection, ShowAll } from "./DetailCards";

/** Shown before "Show all". */
const MEMBER_LIMIT = 6;

interface GroupInfoProps {
  chatUserDetails: any;
}

/** The side panel for a group. */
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

  const [showAllMembers, setShowAllMembers] = useState(false);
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
      photo:
        member.profileImage ||
        friend?.profileImage ||
        (String(member.id) === myId ? userProfile?.profileImage : undefined),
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

        {chatUserDetails.description && <p className="om-about__note">{chatUserDetails.description}</p>}
        {chatUserDetails.link && (
          <dl className="om-facts">
            <Fact label="Link" copy={chatUserDetails.link}>
              <a href={chatUserDetails.link} target="_blank" rel="noreferrer">
                {chatUserDetails.link.replace(/^https?:\/\//, "")}
              </a>
            </Fact>
          </dl>
        )}

        <DetailSection title="Members" count={members.length}>
          <ul className="om-rows">
            {(showAllMembers ? members : members.slice(0, MEMBER_LIMIT)).map(member => (
              <li key={member.id}>
                <div className="om-rows__main">
                  <span className="om-rows__photo">
                    <img src={member.photo || imagePlaceholder} alt="" />
                    <StatusBot status={member.status} isDecorative />
                  </span>
                  <span className="om-rows__text">
                    <span className="om-rows__name">
                      {member.name}
                      {member.isMe && <small> (You)</small>}
                    </span>
                    <span className="om-rows__sub">{member.presence}</span>
                  </span>
                </div>
                {!member.isMe && (
                  <span className="om-rows__actions">
                    <button
                      type="button"
                      className="om-head-btn"
                      aria-label={`Video call ${member.firstName}`}
                      title="Video call"
                      onClick={() => setCallingMember({ ...member, profileImage: member.photo })}
                    >
                      <Video size={16} />
                    </button>
                    <button
                      type="button"
                      className="om-head-btn"
                      aria-label={`Message ${member.firstName}`}
                      title="Message"
                      onClick={() => onOpenChat(member)}
                    >
                      <MessageSquare size={16} />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {!showAllMembers && members.length > MEMBER_LIMIT && (
            <ShowAll count={members.length} onClick={() => setShowAllMembers(true)} />
          )}
        </DetailSection>

        {pinned.length > 0 && (
          <DetailSection title="Pinned messages" count={pinned.length}>
            <PinnedList
              messages={pinned}
              nameOf={m =>
                String(m.meta.sender) === myId
                  ? "You"
                  : members.find(member => String(member.id) === String(m.meta.sender))?.name ||
                    [m.meta.userData?.firstName, m.meta.userData?.lastName].filter(Boolean).join(" ")
              }
            />
          </DetailSection>
        )}

        <SharedSection messages={messages} />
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
