import React from "react";
import { createSelector } from "reselect";

import { useRedux } from "../../../hooks/index";
import {
  changeSelectedChat,
  getChannelDetails,
  getChatUserConversations,
} from "../../../redux/actions";

import AppSimpleBar from "../../../components/AppSimpleBar";
import StatusBot, { statusLook } from "../../../components/StatusBot";
import { DetailHeader, DetailProfile, DetailSection, InfoRow, MediaSection, PinnedList } from "./DetailCards";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import emailIcon from "../../../assets/images/omega/d-sms.svg";
import mapIcon from "../../../assets/images/omega/d-map.svg";

interface ContactInfoProps {
  chatUserDetails: any;
  onClose: () => void;
  onToggleFavourite: () => void;
}

/** The side panel for a one-to-one chat. Same cards as a channel's ("Detail group"). */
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

  return (
    <div className="om-detail">
      <DetailHeader onClose={onClose} />
      <AppSimpleBar className="ws-detail-panel om-detail__scroll">
        <DetailProfile
          name={fullName}
          subtitle={chatUserDetails.about || statusLook(chatUserDetails.status).label}
          avatar={
            <>
              <img src={chatUserDetails.profileImage || imagePlaceholder} alt="" />
              <StatusBot status={chatUserDetails.status} className="om-detail-profile__status" />
            </>
          }
        />

        <DetailSection title="Contact detail" defaultOpen>
          <InfoRow
            icon={<img src={emailIcon} alt="" width={16} height={16} />}
            label="Email"
            tone={chatUserDetails.email ? "link" : "muted"}
            copy={chatUserDetails.email || undefined}
          >
            {chatUserDetails.email ? (
              <a href={`mailto:${chatUserDetails.email}`} title={chatUserDetails.email}>
                {chatUserDetails.email}
              </a>
            ) : (
              "Not shared"
            )}
          </InfoRow>
          {chatUserDetails.location && (
            <InfoRow icon={<img src={mapIcon} alt="" width={16} height={16} />} label="Location">
              {chatUserDetails.location}
            </InfoRow>
          )}
          <InfoRow icon={<i className="bx bx-pulse" />} label="Status" tone="plain">
            {statusLook(chatUserDetails.status).label}
          </InfoRow>
        </DetailSection>

        <DetailSection title="Pinned messages" count={pinned.length}>
          <PinnedList messages={pinned} />
        </DetailSection>

        {channels.length > 0 && (
          <DetailSection title="Groups in common" count={channels.length}>
            <div className="ws-chip-row om-chip-row">
              {channels.map((c: any) => (
                <button key={c.id} type="button" className="ws-chip" onClick={() => openChannel(c.id)}>
                  # {c.name}
                </button>
              ))}
            </div>
          </DetailSection>
        )}

        <MediaSection messages={messages} />

        <div className="om-detail__footer">
          <button type="button" className="om-link-btn" onClick={onToggleFavourite} aria-pressed={!!chatUserDetails.isFavourite}>
            <i className={chatUserDetails.isFavourite ? "bx bxs-pin" : "bx bx-pin"} />
            {chatUserDetails.isFavourite ? "Unpin chat" : "Pin chat"}
          </button>
        </div>
      </AppSimpleBar>
    </div>
  );
};

export default ContactInfo;
