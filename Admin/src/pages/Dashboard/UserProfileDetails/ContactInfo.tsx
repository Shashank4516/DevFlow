import React, { useState } from "react";
import classnames from "classnames";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";

// hooks
import { useRedux } from "../../../hooks/index";

// actions
import {
  changeSelectedChat,
  getChannelDetails,
  getChatUserConversations,
} from "../../../redux/actions";

// constants
import { STATUS_TYPES } from "../../../constants";

// interface
import { AttachedfileItemTypes, MediaListItemTypes } from "../../../data/myProfile";

import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";

interface ContactInfoProps {
  chatUserDetails: any;
  onClose: () => void;
  onOpenAudio: () => void;
  onOpenVideo: () => void;
  onToggleFavourite: () => void;
  onToggleArchive: () => void;
}

const MEDIA_LIMIT = 6;

const presenceOf = (status?: string) => {
  switch (status) {
    case STATUS_TYPES.ACTIVE:
      return { label: "Active now", tone: "online" };
    case STATUS_TYPES.AWAY:
      return { label: "Away", tone: "away" };
    case STATUS_TYPES.DO_NOT_DISTURB:
      return { label: "Do not disturb", tone: "busy" };
    default:
      return { label: "Offline", tone: "offline" };
  }
};

/** Colour family for a file row, from its extension. */
const fileKind = (name: string) => {
  const ext = (name.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "fig"].includes(ext)) return "image";
  if (["doc", "docx", "txt", "md"].includes(ext)) return "doc";
  if (["zip", "rar", "7z", "gz"].includes(ext)) return "zip";
  return "file";
};

/** Contact info panel for a one-to-one chat. Channels use GroupInfo instead. */
const ContactInfo = ({
  chatUserDetails,
  onClose,
  onOpenAudio,
  onOpenVideo,
  onToggleFavourite,
  onToggleArchive,
}: ContactInfoProps) => {
  const { dispatch } = useRedux();
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAllMedia, setShowAllMedia] = useState(false);

  const fullName =
    chatUserDetails.name ||
    [chatUserDetails.firstName, chatUserDetails.lastName].filter(Boolean).join(" ") ||
    "Unknown";
  const presence = presenceOf(chatUserDetails.status);
  const channels: any[] = chatUserDetails.channels || [];
  const media: MediaListItemTypes[] = chatUserDetails.media?.list || [];
  const files: AttachedfileItemTypes[] = chatUserDetails.attachedFiles?.list || [];
  const visibleMedia = showAllMedia ? media : media.slice(0, MEDIA_LIMIT);
  const hiddenMedia = media.length - MEDIA_LIMIT;

  const openChannel = (id: string | number) => {
    dispatch(getChannelDetails(id));
    dispatch(getChatUserConversations(id));
    dispatch(changeSelectedChat(id));
  };

  return (
    <div className="contact-info">
      <div className="contact-info__top">
        <button type="button" className="contact-info__round" onClick={onClose} aria-label="Close contact info">
          <i className="bx bx-x d-none d-lg-block"></i>
          <i className="bx bx-left-arrow-alt d-lg-none"></i>
        </button>
        <h2 className="contact-info__heading">Contact info</h2>
        <Dropdown isOpen={menuOpen} toggle={() => setMenuOpen(o => !o)}>
          <DropdownToggle tag="button" type="button" className="contact-info__round" aria-label="More options">
            <i className="bx bx-dots-horizontal-rounded"></i>
          </DropdownToggle>
          <DropdownMenu end>
            <DropdownItem className="d-flex justify-content-between align-items-center" onClick={onToggleArchive}>
              {chatUserDetails.isArchived ? "Unarchive chat" : "Archive chat"}
              <i className={classnames("bx text-muted ms-3", chatUserDetails.isArchived ? "bx-archive-out" : "bx-archive")}></i>
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>

      <div className="contact-info__scroll">
        <div className="contact-info__identity">
          <div className={classnames("contact-info__avatar", `is-${presence.tone}`)}>
            <img src={chatUserDetails.profileImage || imagePlaceholder} alt="" />
            <span className="contact-info__dot" aria-hidden="true"></span>
          </div>
          <h3 className="contact-info__name" title={fullName}>
            {fullName}
          </h3>
          {chatUserDetails.about && <p className="contact-info__about">{chatUserDetails.about}</p>}
          <span className={classnames("contact-info__presence", `is-${presence.tone}`)}>{presence.label}</span>
        </div>

        <div className="contact-info__actions">
          <button type="button" className="contact-info__action" onClick={onOpenAudio}>
            <i className="bx bx-phone"></i>
            <span>Audio</span>
          </button>
          <button type="button" className="contact-info__action" onClick={onOpenVideo}>
            <i className="bx bx-video"></i>
            <span>Video</span>
          </button>
          <button
            type="button"
            className={classnames("contact-info__action", { "is-active": chatUserDetails.isFavourite })}
            onClick={onToggleFavourite}
            aria-pressed={!!chatUserDetails.isFavourite}
          >
            <i className={classnames("bx", chatUserDetails.isFavourite ? "bxs-heart" : "bx-heart")}></i>
            <span>{chatUserDetails.isFavourite ? "Favourited" : "Favourite"}</span>
          </button>
        </div>

        <section className="contact-info__section">
          <ul className="contact-info__card">
            <li className="contact-info__row">
              <i className="bx bx-envelope"></i>
              <div className="contact-info__row-main">
                <span className="contact-info__label">Email</span>
                {chatUserDetails.email ? (
                  <a className="contact-info__value" href={`mailto:${chatUserDetails.email}`}>
                    {chatUserDetails.email}
                  </a>
                ) : (
                  <span className="contact-info__value is-empty">Not shared</span>
                )}
              </div>
            </li>
            <li className="contact-info__row">
              <i className="bx bx-map"></i>
              <div className="contact-info__row-main">
                <span className="contact-info__label">Location</span>
                <span className={classnames("contact-info__value", { "is-empty": !chatUserDetails.location })}>
                  {chatUserDetails.location || "Not shared"}
                </span>
              </div>
            </li>
          </ul>
        </section>

        {channels.length > 0 && (
          <section className="contact-info__section">
            <h4 className="contact-info__section-title">
              Channels in common <span>{channels.length}</span>
            </h4>
            <div className="contact-info__chips">
              {channels.map((c: any) => (
                <button key={c.id} type="button" className="contact-info__chip" onClick={() => openChannel(c.id)}>
                  <span className="contact-info__hash">#</span>
                  {c.name}
                </button>
              ))}
            </div>
          </section>
        )}

        {media.length > 0 && (
          <section className="contact-info__section">
            <h4 className="contact-info__section-title">
              Media <span>{media.length}</span>
              {media.length > MEDIA_LIMIT && (
                <button type="button" className="contact-info__link" onClick={() => setShowAllMedia(s => !s)}>
                  {showAllMedia ? "Show less" : "Show all"}
                </button>
              )}
            </h4>
            <div className="contact-info__media">
              {visibleMedia.map((m, i) => {
                const more = !showAllMedia && i === MEDIA_LIMIT - 1 && hiddenMedia > 0;
                return (
                  <a
                    key={m.id}
                    href={m.url}
                    target="_blank"
                    rel="noreferrer"
                    className="contact-info__thumb"
                    onClick={more ? e => (e.preventDefault(), setShowAllMedia(true)) : undefined}
                  >
                    <img src={m.url} alt="" loading="lazy" />
                    {more && <span className="contact-info__more">+{hiddenMedia + 1}</span>}
                  </a>
                );
              })}
            </div>
          </section>
        )}

        {files.length > 0 && (
          <section className="contact-info__section">
            <h4 className="contact-info__section-title">
              Files <span>{files.length}</span>
            </h4>
            <ul className="contact-info__files">
              {files.map(f => (
                <li key={f.id} className="contact-info__file">
                  <span className={classnames("contact-info__file-icon", `is-${fileKind(f.fileName)}`)}>
                    <i className={f.icon || "bx bx-file"}></i>
                  </span>
                  <div className="contact-info__row-main">
                    <span className="contact-info__file-name" title={f.fileName}>
                      {f.fileName}
                    </span>
                    <span className="contact-info__label">{f.size}</span>
                  </div>
                  {f.downloadUrl && f.downloadUrl !== "#" && (
                    <a
                      className="contact-info__download"
                      href={f.downloadUrl}
                      download={f.fileName}
                      aria-label={`Download ${f.fileName}`}
                    >
                      <i className="bx bx-download"></i>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
};

export default ContactInfo;
