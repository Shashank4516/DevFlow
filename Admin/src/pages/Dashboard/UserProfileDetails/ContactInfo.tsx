import React from "react";
import { createSelector } from "reselect";
import { Pin, PinOff } from "lucide-react";

import { useRedux } from "../../../hooks/index";
import {
  changeSelectedChat,
  getChannelDetails,
  getChatUserConversations,
} from "../../../redux/actions";

import AppSimpleBar from "../../../components/AppSimpleBar";
import GroupBot from "../../../components/GroupBot";
import StatusBot, { statusLook } from "../../../components/StatusBot";
import { DetailHeader, DetailProfile, DetailSection, Fact, PinnedList, SharedSection } from "./DetailCards";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";

interface ContactInfoProps {
  chatUserDetails: any;
  onClose: () => void;
  onToggleFavourite: () => void;
}

/** The side panel for a one-to-one chat. Same parts as a group's. */
const ContactInfo = ({ chatUserDetails, onClose, onToggleFavourite }: ContactInfoProps) => {
  const { dispatch, useAppSelector } = useRedux();
  const conversation = createSelector(
    (state: any) => state.Chats,
    chats => chats.chatUserConversations,
  );
  const chatUserConversations = useAppSelector(conversation);

  const fullName =
    chatUserDetails.name ||
    [chatUserDetails.firstName, chatUserDetails.lastName].filter(Boolean).join(" ") ||
    "Unknown";
  const channels: any[] = chatUserDetails.channels || [];

  const openChannel = (id: string | number) => {
    dispatch(getChannelDetails(id));
    dispatch(getChatUserConversations(id));
    dispatch(changeSelectedChat(id));
  };

  const messages: any[] = chatUserConversations?.messages || [];
  const pinned = messages.filter((m: any) => m.isPinned);

  const PinIcon = chatUserDetails.isFavourite ? PinOff : Pin;
  const pinLabel = chatUserDetails.isFavourite ? "Unpin chat" : "Pin chat";

  return (
    <div className="om-detail">
      <DetailHeader onClose={onClose} />
      <AppSimpleBar className="ws-detail-panel om-detail__scroll">
        <DetailProfile
          name={fullName}
          subtitle={chatUserDetails.about}
          avatar={
            <>
              <img src={chatUserDetails.profileImage || imagePlaceholder} alt="" />
              <StatusBot status={chatUserDetails.status} isDecorative />
            </>
          }
          action={
            <button
              type="button"
              className="om-head-btn"
              onClick={onToggleFavourite}
              aria-label={pinLabel}
              title={pinLabel}
            >
              <PinIcon size={16} />
            </button>
          }
        />

        <dl className="om-facts">
          <Fact label="Status">{statusLook(chatUserDetails.status).label}</Fact>
          <Fact label="Email" copy={chatUserDetails.email || undefined} isMuted={!chatUserDetails.email}>
            {chatUserDetails.email ? (
              <a href={`mailto:${chatUserDetails.email}`} title={chatUserDetails.email}>
                {chatUserDetails.email}
              </a>
            ) : (
              "Not shared"
            )}
          </Fact>
          {chatUserDetails.location && <Fact label="Location">{chatUserDetails.location}</Fact>}
        </dl>

        {pinned.length > 0 && (
          <DetailSection title="Pinned messages" count={pinned.length}>
            <PinnedList
              messages={pinned}
              nameOf={m => (String(m.meta.sender) === String(chatUserDetails.id) ? fullName : "You")}
            />
          </DetailSection>
        )}

        {channels.length > 0 && (
          <DetailSection title="Groups in common" count={channels.length}>
            <ul className="om-rows">
              {channels.map((c: any) => (
                <li key={c.id}>
                  <button type="button" className="om-rows__main" onClick={() => openChannel(c.id)}>
                    <span className="om-rows__photo">
                      <GroupBot id={c.id} />
                    </span>
                    <span className="om-rows__name">{c.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </DetailSection>
        )}

        <SharedSection messages={messages} />
      </AppSimpleBar>
    </div>
  );
};

export default ContactInfo;
