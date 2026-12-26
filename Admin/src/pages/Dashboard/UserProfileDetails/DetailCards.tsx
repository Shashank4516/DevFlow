import React, { useMemo, useState } from "react";
import classnames from "classnames";

// Figma: Omega - HR Chat Dashboard, "Details" (228:4176).
import closeIcon from "../../../assets/images/omega/close.svg";
import chevronUp from "../../../assets/images/omega/chevron-up.svg";
import chevronDown from "../../../assets/images/omega/chevron-down.svg";
import copyIcon from "../../../assets/images/omega/copy.svg";

/** "Details" and the close button. */
export const DetailHeader = ({ onClose }: { onClose: () => void }) => (
  <header className="om-panel-head om-detail-head">
    <h2 className="om-panel-head__title">Details</h2>
    <button type="button" className="om-square-btn om-square-btn--outline" onClick={onClose} aria-label="Close details">
      <img src={closeIcon} alt="" width={14} height={14} />
    </button>
  </header>
);

/** Photo, name and role, centred. */
export const DetailProfile = ({
  avatar,
  name,
  subtitle,
}: {
  avatar: React.ReactNode;
  name: string;
  subtitle?: React.ReactNode;
}) => (
  <div className="om-detail-profile">
    <div className="om-detail-profile__avatar">{avatar}</div>
    <div className="om-detail-profile__text">
      <h3 className="om-detail-profile__name" title={name}>
        {name}
      </h3>
      {subtitle && <p className="om-detail-profile__sub">{subtitle}</p>}
    </div>
  </div>
);

/** A section that opens and closes, as "Contact detail", "Starred message" and "Media". */
export const DetailSection = ({
  title,
  count,
  defaultOpen = false,
  children,
}: {
  title: string;
  count?: number;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const id = `om-sec-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section className={classnames("om-section", { "is-open": open })}>
      <button
        type="button"
        className="om-section__head"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(o => !o)}
      >
        <span className="om-section__title">
          {title}
          {!!count && <span className="om-count">{count > 99 ? "99+" : count}</span>}
        </span>
        <img src={open ? chevronUp : chevronDown} alt="" width={16} height={16} />
      </button>
      {open && (
        <div className="om-section__body" id={id}>
          {children}
        </div>
      )}
    </section>
  );
};

/** Copies text and says so for a moment. */
const CopyButton = ({ text, label }: { text: string; label: string }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={classnames("om-copy", { "is-copied": copied })}
      aria-label={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
      title={copied ? "Copied" : "Copy"}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(
          () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1400);
          },
          () => undefined,
        );
      }}
    >
      {copied ? <i className="bx bx-check" /> : <img src={copyIcon} alt="" width={14} height={14} />}
    </button>
  );
};

/** One "Contact detail" row: icon box, label, value, and an optional copy button. */
export const InfoRow = ({
  icon,
  label,
  children,
  copy,
  tone = "plain",
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  copy?: string;
  tone?: "link" | "plain" | "muted";
}) => (
  <div className="om-info-row">
    <span className="om-info-row__icon">{icon}</span>
    <span className="om-info-row__text">
      <span className="om-info-row__label">{label}</span>
      <span className={classnames("om-info-row__value", `is-${tone}`)}>
        <span className="om-info-row__content">{children}</span>
        {copy && <CopyButton text={copy} label={label} />}
      </span>
    </span>
  </div>
);

/** Pinned messages of this chat; a click scrolls to the message. */
export const PinnedList = ({ messages }: { messages: any[] }) => {
  if (!messages.length) return <p className="om-empty">Pin a message from its menu to keep it here.</p>;
  const jump = (mId: string | number) => {
    const row = document.querySelector<HTMLElement>(`#chat-conversation-list [data-mid="${mId}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    const bubble = row.querySelector(".ctext-wrap-content");
    bubble?.classList.add("om-find-hit");
    window.setTimeout(() => bubble?.classList.remove("om-find-hit"), 1600);
  };
  return (
    <ul className="om-pinned-list">
      {messages.map((m: any) => (
        <li key={m.mId}>
          <button type="button" className="om-pinned-list__item" onClick={() => jump(m.mId)}>
            <i className="bx bx-pin" aria-hidden />
            <span>{m.text || (m.image?.length ? "Photo" : m.attachments?.length ? "Attachment" : "Message")}</span>
          </button>
        </li>
      ))}
    </ul>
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
  { id: "media", label: "Image" },
  { id: "docs", label: "Document" },
  { id: "link", label: "Link" },
];

const EMPTY: Record<MediaTab, string> = {
  media: "No photos shared yet.",
  link: "No links shared yet.",
  docs: "No files shared yet.",
};

const GRID_LIMIT = 4;

/** Everything shared in this chat: Image / Document / Link. */
export const MediaSection = ({ messages }: { messages: any[] }) => {
  const [tab, setTab] = useState<MediaTab>("media");
  const [showAll, setShowAll] = useState(false);
  const shared = useMemo(() => collectShared(messages), [messages]);
  const items = tab === "media" ? shared.media : tab === "link" ? shared.links : shared.docs;
  const collapsed = !showAll && items.length > GRID_LIMIT;
  const tiles = collapsed ? items.slice(0, GRID_LIMIT) : items;
  // The last tile is covered by "+N": it counts itself and everything after it.
  const more = items.length - GRID_LIMIT + 1;

  return (
    <DetailSection title="Media" defaultOpen>
      <div className="om-segmented" role="tablist" aria-label="Shared in this chat">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={classnames("om-segmented__tab", { "is-active": tab === t.id })}
            onClick={() => {
              setTab(t.id);
              setShowAll(false);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="om-empty">{EMPTY[tab]}</p>
      ) : tab === "media" ? (
        <div className="om-media-grid">
          {tiles.map((item, i) => {
            const isMore = collapsed && i === GRID_LIMIT - 1;
            return isMore ? (
              <button
                key={item.key}
                type="button"
                className="om-media-grid__tile is-more"
                onClick={() => setShowAll(true)}
                aria-label={`Show ${more} more`}
              >
                <img src={item.url} alt="" loading="lazy" />
                <span>+{more}</span>
              </button>
            ) : (
              <a key={item.key} href={item.url} target="_blank" rel="noreferrer" className="om-media-grid__tile">
                <img src={item.url} alt="" loading="lazy" />
              </a>
            );
          })}
        </div>
      ) : (
        <ul className="ws-shared-list om-shared-list">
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
    </DetailSection>
  );
};
