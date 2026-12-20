import React from "react";
import classnames from "classnames";
import { createSelector } from "reselect";

import { useRedux } from "../../../hooks/index";
import {
  changeSelectedChat,
  getChannelDetails,
  getChatUserConversations,
} from "../../../redux/actions";
import { STATUS_TYPES } from "../../../constants";

import AppSimpleBar from "../../../components/AppSimpleBar";
import { DetailCard, DetailRow, MediaCard } from "./DetailCards";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import onlineDot from "../../../assets/images/wordsnap/online.svg";

interface ContactInfoProps {
  chatUserDetails: any;
  onClose: () => void;
  onToggleFavourite: () => void;
}

const presenceOf = (status?: string) => {
  switch (status) {
    case STATUS_TYPES.ACTIVE:
      return { label: "Online", tone: "online" };
    case STATUS_TYPES.AWAY:
      return { label: "Away", tone: "away" };
    case STATUS_TYPES.DO_NOT_DISTURB:
      return { label: "Do not disturb", tone: "busy" };
    default:
      return { label: "Offline", tone: "offline" };
  }
};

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
  const presence = presenceOf(chatUserDetails.status);
  const channels: any[] = chatUserDetails.channels || [];

  const openChannel = (id: string | number) => {
    dispatch(getChannelDetails(id));
    dispatch(getChatUserConversations(id));
    dispatch(changeSelectedChat(id));
  };

  return (
    <AppSimpleBar className="ws-detail-panel">
      <div className="ws-detail-panel__inner">
        <DetailCard
          title="Contact info"
          onClose={onClose}
          name={fullName}
          subtitle={<span className={classnames("ws-presence", `is-${presence.tone}`)}>{presence.label}</span>}
          avatar={
            <>
              <img src={chatUserDetails.profileImage || imagePlaceholder} alt="" />
              {presence.tone === "online" && (
                <img src={onlineDot} alt="" width={12} height={12} className="ws-detail-card__online" />
              )}
            </>
          }
        >
          {chatUserDetails.about && (
            <DetailRow label="About" stacked>
              <p className="ws-detail-row__text">{chatUserDetails.about}</p>
            </DetailRow>
          )}
          <DetailRow label="Email">
            {chatUserDetails.email ? (
              <a className="ws-detail-row__link" href={`mailto:${chatUserDetails.email}`} title={chatUserDetails.email}>
                {chatUserDetails.email}
              </a>
            ) : (
              <span className="ws-detail-row__muted">Not shared</span>
            )}
          </DetailRow>
          {chatUserDetails.location && (
            <DetailRow label="Location">
              <span className="ws-detail-row__plain">{chatUserDetails.location}</span>
            </DetailRow>
          )}
          <DetailRow label="Pinned chat">
            <button
              type="button"
              className="ws-detail-row__action"
              onClick={onToggleFavourite}
              aria-pressed={!!chatUserDetails.isFavourite}
            >
              {chatUserDetails.isFavourite ? "Unpin" : "Pin"}
            </button>
          </DetailRow>
          {channels.length > 0 && (
            <DetailRow label="Groups in common" stacked>
              <div className="ws-chip-row">
                {channels.map((c: any) => (
                  <button key={c.id} type="button" className="ws-chip" onClick={() => openChannel(c.id)}>
                    # {c.name}
                  </button>
                ))}
              </div>
            </DetailRow>
          )}
        </DetailCard>

        <MediaCard messages={chatUserConversations?.messages || []} onClose={onClose} />
      </div>
    </AppSimpleBar>
  );
};

export default ContactInfo;
