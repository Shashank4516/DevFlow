import React, { useMemo, useState } from "react";
import classnames from "classnames";

// Figma: WordSnap - Message Dashboard, "Detail group" (22:3320) and "Media" (22:3364).
import closeIcon from "../../../assets/images/wordsnap/close.svg";
import moreBadge from "../../../assets/images/wordsnap/more-badge.svg";

interface DetailCardProps {
  title: string;
  onClose: () => void;
  avatar: React.ReactNode;
  name: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
}

/** The top card of the side panel: who or what the chat is, then label/value rows. */
export const DetailCard = ({ title, onClose, avatar, name, subtitle, children }: DetailCardProps) => (
  <section className="ws-card ws-detail-card">
    <header className="ws-card__head">
      <h2 className="ws-card__title">{title}</h2>
      <button type="button" className="ws-card__close" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
        <img src={closeIcon} alt="" width={24} height={24} />
      </button>
    </header>
    <div className="ws-detail-card__identity">
      <div className="ws-detail-card__avatar">{avatar}</div>
      <h3 className="ws-detail-card__name" title={name}>
        {name}
      </h3>
      {subtitle && <p className="ws-detail-card__subtitle">{subtitle}</p>}
    </div>
    {children}
  </section>
);

/** A divided row. `stacked` puts the value under the label, as "Descriptions" does. */
export const DetailRow = ({
  label,
  children,
  stacked,
}: {
  label: string;
  children: React.ReactNode;
  stacked?: boolean;
}) => (
  <div className={classnames("ws-detail-row", { "is-stacked": stacked })}>
    <span className="ws-detail-row__label">{label}</span>
    <div className="ws-detail-row__value">{children}</div>
  </div>
);

export type StackPerson = { id: string | number; name: string; photo?: string };

/** Two overlapping faces and a "+N" circle, as the design's Member row. */
export const AvatarStack = ({
  people,
  total,
  onClick,
  expanded,
}: {
  people: StackPerson[];
  total: number;
  onClick?: () => void;
  expanded?: boolean;
}) => {
  const shown = people.slice(0, 2);
  const rest = total - shown.length;
  return (
    <button
      type="button"
      className="ws-avatar-stack"
      onClick={onClick}
      aria-expanded={expanded}
      aria-label={`${total} member${total === 1 ? "" : "s"}${onClick ? ", show list" : ""}`}
    >
      {shown.map(person => (
        <span key={person.id} className="ws-avatar-stack__face" title={person.name}>
          {person.photo ? <img src={person.photo} alt="" /> : person.name.charAt(0).toUpperCase()}
        </span>
      ))}
      {rest > 0 && (
        <span className="ws-avatar-stack__more">
          <img src={moreBadge} alt="" width={40} height={40} />
          <span>+{rest}</span>
        </span>
      )}
    </button>
  );
};

type MediaTab = "media" | "link" | "docs";
type SharedItem = { key: string; url: string; name: string; detail?: string };

const URL_PATTERN = /https?:\/\/[^\s<>"')]+/g;
const IMAGE_FILE = /\.(jpe?g|png|gif|webp|svg|heic|avif)$/i;

/** Sample files carry "#" instead of a link; they can be listed but not shown as photos. */
const hasFile = (url?: string) => !!url && url !== "#";

/** Newest first: what was shared in a conversation, split as the Media card's tabs. */
export const collectShared = (messages: any[]) => {
  const media: SharedItem[] = [];
  const links: SharedItem[] = [];
  const docs: SharedItem[] = [];
  [...(messages || [])].reverse().forEach((message: any) => {
    (message.image || []).forEach((image: any) => {
      if (hasFile(image.downloadLink)) {
        media.push({ key: `${message.mId}-i-${image.id}`, url: image.downloadLink, name: "Photo" });
      }
    });
    (message.attachments || [])
      .filter((file: any) => file.type !== "voice")
      .forEach((file: any) => {
        const item = {
          key: `${message.mId}-f-${file.id}`,
          url: file.downloadLink,
          name: file.name || "File",
          detail: file.desc,
        };
        if (IMAGE_FILE.test(file.name || "") && hasFile(file.downloadLink)) media.push(item);
        else docs.push(item);
      });
    const found: string[] = (typeof message.text === "string" && message.text.match(URL_PATTERN)) || [];
    found.forEach((url, i) => {
      let host = url;
      try {
        host = new URL(url).host;
      } catch {
        /* keep the raw text */
      }
      links.push({ key: `${message.mId}-l-${i}`, url, name: host, detail: url });
    });
  });
  return { media, links, docs };
};

const TABS: { id: MediaTab; label: string }[] = [
  { id: "media", label: "Media" },
  { id: "link", label: "Link" },
  { id: "docs", label: "Docs" },
];

const EMPTY: Record<MediaTab, string> = {
  media: "No photos shared yet.",
  link: "No links shared yet.",
  docs: "No files shared yet.",
};

/** The bottom card: everything shared in this chat. */
export const MediaCard = ({ messages, onClose }: { messages: any[]; onClose: () => void }) => {
  const [tab, setTab] = useState<MediaTab>("media");
  const shared = useMemo(() => collectShared(messages), [messages]);
  const items = tab === "media" ? shared.media : tab === "link" ? shared.links : shared.docs;

  return (
    <section className="ws-card ws-media-card">
      <header className="ws-card__head">
        <h2 className="ws-card__title">Media</h2>
        <button type="button" className="ws-card__close" onClick={onClose} aria-label="Close media">
          <img src={closeIcon} alt="" width={24} height={24} />
        </button>
      </header>
      <div className="ws-tabs ws-media-card__tabs" role="tablist" aria-label="Shared in this chat">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={classnames("ws-tabs__tab", { "is-active": tab === t.id })}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="ws-media-card__body">
        {items.length === 0 ? (
          <p className="ws-media-card__empty">{EMPTY[tab]}</p>
        ) : tab === "media" ? (
          <div className="ws-media-grid">
            {items.map(item => (
              <a key={item.key} href={item.url} target="_blank" rel="noreferrer" className="ws-media-grid__tile">
                <img src={item.url} alt="" loading="lazy" />
              </a>
            ))}
          </div>
        ) : (
          <ul className="ws-shared-list">
            {items.map(item => (
              <li key={item.key}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ws-shared-list__item"
                  download={tab === "docs" ? item.name : undefined}
                >
                  <span className="ws-shared-list__icon">
                    <i className={tab === "link" ? "bx bx-link" : "bx bx-file"} />
                  </span>
                  <span className="ws-shared-list__text">
                    <span className="ws-shared-list__name">{item.name}</span>
                    {item.detail && <span className="ws-shared-list__detail">{item.detail}</span>}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
