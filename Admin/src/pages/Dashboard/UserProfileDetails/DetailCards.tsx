import React, { useMemo, useState } from "react";
import classnames from "classnames";
import { Check, ChevronDown, Copy, Link as LinkIcon, X } from "lucide-react";

import LightBox from "../../../components/LightBox";
import { copyText } from "../../../helpers/copyText";
import { fileIconFor } from "../ConversationUser/MessageMedia";
import { messageSummary } from "../ConversationUser/RepliedMessage";

/** "Details" and the close button. */
export const DetailHeader = ({ onClose }: { onClose: () => void }) => (
  <header className="om-panel-head">
    <h2 className="om-panel-head__title">Details</h2>
    <button type="button" className="om-head-btn" onClick={onClose} aria-label="Close details" title="Close">
      <X size={18} />
    </button>
  </header>
);

/** Who or what this chat is with: picture, name and a line about them. */
export const DetailProfile = ({
  avatar,
  name,
  subtitle,
  action,
}: {
  avatar: React.ReactNode;
  name: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) => (
  <div className="om-about">
    <div className="om-about__avatar">{avatar}</div>
    <div className="om-about__text">
      <h3 title={name}>{name}</h3>
      {subtitle && <p>{subtitle}</p>}
    </div>
    {action}
  </div>
);

/** A titled part of the panel. Open to begin with; the title closes it. */
export const DetailSection = ({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) => {
  const [isOpen, setIsOpen] = useState(true);
  const id = `om-sec-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section className="om-part">
      <button
        type="button"
        className="om-part__head"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(open => !open)}
      >
        {title}
        {!!count && <span>{count}</span>}
        <ChevronDown size={14} aria-hidden />
      </button>
      {isOpen && <div id={id}>{children}</div>}
    </section>
  );
};

const CopyButton = ({ text, label }: { text: string; label: string }) => {
  const [isCopied, setIsCopied] = useState(false);
  const onCopy = async () => {
    if (!(await copyText(text))) return;
    setIsCopied(true);
    window.setTimeout(() => setIsCopied(false), 1400);
  };
  return (
    <button
      type="button"
      className="om-head-btn om-facts__copy"
      aria-label={isCopied ? "Copied" : `Copy ${label.toLowerCase()}`}
      title={isCopied ? "Copied" : "Copy"}
      onClick={onCopy}
    >
      {isCopied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
};

/** One line of facts: the label on the left, the value beside it. Goes inside `<dl className="om-facts">`. */
export const Fact = ({
  label,
  copy,
  isMuted,
  children,
}: {
  label: string;
  /** Adds a button that copies this. */
  copy?: string;
  isMuted?: boolean;
  children: React.ReactNode;
}) => (
  <div>
    <dt>{label}</dt>
    <dd className={classnames({ "is-muted": isMuted })}>
      <span>{children}</span>
      {copy && <CopyButton text={copy} label={label} />}
    </dd>
  </div>
);

/** Pinned messages of this chat; a click scrolls to the message. */
export const PinnedList = ({
  messages,
  nameOf,
}: {
  messages: any[];
  /** Who wrote it. */
  nameOf: (message: any) => string;
}) => {
  const jump = (mId: string | number) => {
    const row = document.querySelector<HTMLElement>(`#chat-conversation-list [data-mid="${mId}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    const bubble = row.querySelector(".om-msg__row");
    bubble?.classList.add("om-find-hit");
    window.setTimeout(() => bubble?.classList.remove("om-find-hit"), 1600);
  };
  return (
    <ul className="om-rows">
      {messages.map((message: any) => (
        <li key={message.mId}>
          <button type="button" className="om-rows__main is-tall" onClick={() => jump(message.mId)} title="Go to message">
            <span className="om-rows__text">
              <span className="om-rows__name">{nameOf(message)}</span>
              <span className="om-rows__quote">{messageSummary(message)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
};

type SharedTab = "media" | "docs" | "links";
type SharedItem = { key: string; url: string; name: string; detail?: string };

const URL_PATTERN = /https?:\/\/[^\s<>"')]+/g;
const IMAGE_FILE = /\.(jpe?g|png|gif|webp|svg|heic|avif)$/i;

/** Sample files carry "#" instead of a link; they can be listed but not shown as photos. */
const hasFile = (url?: string) => !!url && url !== "#";

/** Newest first: what was shared in a conversation, split as the Shared section's tabs. */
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

const TABS: { id: SharedTab; label: string }[] = [
  { id: "media", label: "Photos" },
  { id: "docs", label: "Files" },
  { id: "links", label: "Links" },
];

/** Shown before "Show all". */
const LIMIT: Record<SharedTab, number> = { media: 6, docs: 4, links: 4 };

/** Photos, files and links shared in this chat. Only the kinds there are get a tab, and one kind needs none. */
export const SharedSection = ({ messages }: { messages: any[] }) => {
  const shared = useMemo(() => collectShared(messages), [messages]);
  const tabs = TABS.filter(t => shared[t.id].length);
  const [picked, setPicked] = useState<SharedTab | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);

  const tab = tabs.find(t => t.id === picked)?.id ?? tabs[0]?.id;
  const items = tab ? shared[tab] : [];
  const visible = tab && !showAll ? items.slice(0, LIMIT[tab]) : items;

  return (
    <DetailSection title="Shared">
      {!tab && <p className="om-part__empty">Photos, files and links from this chat show up here.</p>}
      {tabs.length > 1 && (
        <div className="om-part__tabs" role="tablist" aria-label="Shared in this chat">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => {
                setPicked(t.id);
                setShowAll(false);
              }}
            >
              {t.label} <span>{shared[t.id].length}</span>
            </button>
          ))}
        </div>
      )}
      {tab === "media" && (
        <div className="om-photos">
          {visible.map((item, index) => (
            <button key={item.key} type="button" onClick={() => setOpened(index)} aria-label={`Open photo ${index + 1}`}>
              <img src={item.url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {tab && tab !== "media" && (
        <ul className="om-rows">
          {visible.map(item => {
            const Icon = tab === "links" ? LinkIcon : fileIconFor(item.name);
            return (
              <li key={item.key}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="om-rows__main"
                  download={tab === "docs" ? item.name : undefined}
                >
                  <Icon size={18} strokeWidth={1.75} aria-hidden />
                  <span className="om-rows__text">
                    <span className="om-rows__name">{item.name}</span>
                    {item.detail && <span className="om-rows__sub">{item.detail}</span>}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {visible.length < items.length && <ShowAll count={items.length} onClick={() => setShowAll(true)} />}
      {opened !== null && (
        <LightBox
          isOpen
          images={shared.media.map(item => ({ downloadLink: item.url }))}
          defaultIdx={opened}
          onClose={() => setOpened(null)}
        />
      )}
    </DetailSection>
  );
};

export const ShowAll = ({ count, onClick }: { count: number; onClick: () => void }) => (
  <button type="button" className="om-part__more" onClick={onClick}>
    Show all {count}
  </button>
);
