import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import classnames from "classnames";
import { format } from "date-fns";
import {
  FileText,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Paperclip,
  PhoneOff,
  Pin,
  PinOff,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "react-toastify";

import {
  getChannelMessages,
  getChatUserConversations,
  sendChannelMessage,
  sendMessage,
  uploadMessageAttachment,
} from "../api/chats";
import GroupBot from "./GroupBot";
import { LargeBots, onlyBots } from "./botEmoji";
import EmojiButton, { useInsertEmoji } from "./botEmoji/EmojiButton";
import SendDots from "./SendDots";
import { SkeletonMessages } from "./Skeleton";

/** Below this width the side panel covers the call instead of sitting next to it. */
const PANEL_BESIDE_FROM = 992;

export type VideoCallTile = {
  id: string;
  name: string;
  /** Profile photo, shown whenever there is no video to show. */
  avatar?: string;
  /** The live video element that the WebRTC session plays into. See createCallVideo. */
  videoElement?: HTMLVideoElement | null;
  /** A live remote stream. */
  stream?: MediaStream;
  /** A still sample feed, used in demo mode. */
  sampleImage?: string;
  /** Zoom for a sample whose edges shouldn't show. */
  sampleZoom?: number;
  isLocal?: boolean;
  micOn: boolean;
  cameraOn: boolean;
};

export type VideoCallChat = {
  channelId?: string | number;
  personalUserId?: string | number;
};

interface VideoCallScreenProps {
  /** Who the call is with: a person, or a group. */
  title: string;
  /** Shown while there is nobody on screen yet. A group shows its bot instead. */
  photo?: string;
  mainTile: VideoCallTile | null;
  stripTiles: VideoCallTile[];
  micEnabled: boolean;
  cameraEnabled: boolean;
  isConnected: boolean;
  /** The call could not go on; `statusText` says why. */
  isFailed?: boolean;
  /** Shown while the call is not connected. */
  statusText?: string;
  chat: VideoCallChat;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onEnd: () => void;
}

/** Counts from the moment the call connected, not from the first ring. */
const CallTime = ({ since }: { since: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return (
    <span className="vc-time">
      {hours > 0 && `${hours}:`}
      {two((seconds % 3600) / 60)}:{two(seconds % 60)}
    </span>
  );
};

/* ─── Pictures ─────────────────────────────────────────────── */

/**
 * The session holds on to its video element for the whole call, so the element is made
 * once and moved between the floating window and the full screen. Re-creating it would
 * cut the picture off every time the view changes.
 */
export const createCallVideo = () => {
  const video = document.createElement("video");
  video.autoplay = true;
  video.playsInline = true;
  return video;
};

const VideoSlot = ({
  video,
  muted,
  hidden,
  mirrored,
}: {
  video: HTMLVideoElement;
  muted: boolean;
  hidden: boolean;
  mirrored: boolean;
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    video.className = "vc-tile__video";
    hostRef.current?.appendChild(video);
    // Moving a video element in the page pauses it.
    video.play().catch(() => {});
  }, [video]);
  useEffect(() => {
    video.muted = muted;
    video.classList.toggle("is-hidden", hidden);
    video.classList.toggle("is-mirrored", mirrored);
  }, [video, muted, hidden, mirrored]);
  return <div ref={hostRef} className="vc-tile__slot" />;
};

const StreamVideo = ({ stream, muted }: { stream: MediaStream; muted: boolean }) => {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className="vc-tile__video" />;
};

const Avatar = ({ name, photo }: { name: string; photo?: string }) => {
  const [isBroken, setIsBroken] = useState(false);
  return photo && !isBroken ? (
    <img
      className="vc-avatar"
      src={photo}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setIsBroken(true)}
    />
  ) : (
    <span className="vc-avatar" aria-hidden>
      {name.charAt(0).toUpperCase()}
    </span>
  );
};

const TileMedia = ({ tile, speakerMuted }: { tile: VideoCallTile; speakerMuted: boolean }) => {
  const muted = !!tile.isLocal || speakerMuted;
  const hasPicture = tile.cameraOn && !!(tile.videoElement || tile.stream || tile.sampleImage);
  return (
    <>
      {tile.videoElement && (
        <VideoSlot
          video={tile.videoElement}
          muted={muted}
          hidden={!tile.cameraOn}
          mirrored={!!tile.isLocal}
        />
      )}
      {tile.stream && tile.cameraOn && <StreamVideo stream={tile.stream} muted={muted} />}
      {tile.sampleImage && tile.cameraOn && (
        <img
          src={tile.sampleImage}
          alt=""
          draggable={false}
          className="vc-tile__sample"
          style={tile.sampleZoom ? { transform: `scale(${tile.sampleZoom})` } : undefined}
        />
      )}
      {!hasPicture && (
        <div className="vc-tile__off">
          <Avatar name={tile.name} photo={tile.avatar} />
        </div>
      )}
    </>
  );
};

/* ─── The stage: where everybody's picture goes ────────────── */

type Box = { left: number; top: number; width: number; height: number };
const PICTURE_SHAPE = 16 / 10;

/** Equal boxes that fill the space, in the number of columns that makes the pictures largest. */
const gridBoxes = (count: number, width: number, height: number, gap: number): Box[] => {
  const sizeFor = (columns: number) => {
    const rows = Math.ceil(count / columns);
    return {
      columns,
      w: (width - gap * (columns - 1)) / columns,
      h: (height - gap * (rows - 1)) / rows,
    };
  };
  const best = Array.from({ length: count }, (_, i) => sizeFor(i + 1)).reduce((a, b) =>
    Math.min(b.w, b.h * PICTURE_SHAPE) > Math.min(a.w, a.h * PICTURE_SHAPE) ? b : a,
  );
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / best.columns);
    // The last row may be shorter, so it is centred.
    const inRow = Math.min(best.columns, count - row * best.columns);
    const indent = ((best.columns - inRow) * (best.w + gap)) / 2;
    return {
      left: indent + (i % best.columns) * (best.w + gap),
      top: row * (best.h + gap),
      width: best.w,
      height: best.h,
    };
  });
};

/** One picture large, the others in a row under it. */
const pinnedBoxes = (count: number, pinned: number, width: number, height: number, gap: number): Box[] => {
  const others = count - 1;
  const rowHeight = Math.min(132, Math.max(64, height * 0.2));
  const w = Math.min(rowHeight * PICTURE_SHAPE, (width - gap * (others - 1)) / others);
  const start = (width - others * w - gap * (others - 1)) / 2;
  return Array.from({ length: count }, (_, i) =>
    i === pinned
      ? { left: 0, top: 0, width, height: height - rowHeight - gap }
      : {
          left: start + (i < pinned ? i : i - 1) * (w + gap),
          top: height - rowHeight,
          width: w,
          height: rowHeight,
        },
  );
};

/** One picture fills the space, with the other small in its corner. */
const cornerBox = (width: number, height: number): Box => {
  const isUpright = height > width;
  const w = isUpright ? Math.max(92, width * 0.26) : Math.min(232, Math.max(104, width * 0.22));
  const h = isUpright ? (w * 4) / 3 : w / PICTURE_SHAPE;
  const margin = width > 700 ? 16 : 10;
  return { left: width - w - margin, top: height - h - margin, width: w, height: h };
};

/** Nobody is on screen yet: who you are calling, in the same field of dots as an incoming call. */
const Waiting = ({
  title,
  photo,
  groupId,
  text,
  isFailed,
}: {
  title: string;
  photo?: string;
  groupId?: string | number;
  text: string;
  isFailed?: boolean;
}) => (
  <div className={classnames("vc-wait", { "is-failed": isFailed })}>
    <span className="vc-wait__wave" aria-hidden />
    <span className="vc-wait__wave" aria-hidden />
    <div className="vc-wait__who">
      {groupId != null ? (
        <span className="vc-wait__bot">
          <GroupBot id={groupId} isBusy={!isFailed} />
        </span>
      ) : (
        <Avatar name={title} photo={photo} />
      )}
      <strong>{title}</strong>
      <p role="status">{text}</p>
    </div>
  </div>
);

type StageProps = Pick<
  VideoCallScreenProps,
  "title" | "photo" | "isFailed" | "statusText" | "chat"
> & {
  connectedAt: number | null;
  people: VideoCallTile[];
  speakerMuted: boolean;
  /** At most this many pictures; the last one says how many more there are. */
  max?: number;
  /** Lets you click a picture to make it large. */
  canPin?: boolean;
};

const CallStage = ({
  people,
  title,
  photo,
  connectedAt,
  isFailed,
  statusText,
  chat,
  speakerMuted,
  max = Infinity,
  canPin,
}: StageProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const stage = ref.current;
    if (!stage) return undefined;
    const measure = () => setSize({ width: stage.clientWidth, height: stage.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const isGroup = chat.channelId != null;
  const others = people.filter(person => !person.isLocal);
  // Your camera is off once the call has failed.
  const me = isFailed ? undefined : people.find(person => person.isLocal);
  // Once connected, a short drop keeps the picture, with the status on top of it.
  const isWaiting = others.length === 0 || (!isGroup && (connectedAt === null || !!isFailed));
  const isPair = others.length < 2;

  const shownOthers = others.slice(0, others.length + 1 > max ? max - 1 : undefined);
  const hiddenCount = others.length - shownOthers.length;
  const tiles = me ? [...shownOthers, me] : shownOthers;
  const pinned = canPin ? tiles.findIndex(tile => tile.id === pinnedId) : -1;

  const { width, height } = size;
  const gap = width > 700 ? 12 : 4;
  const full: Box = { left: 0, top: 0, width, height };
  // With two people, the small picture is yours, unless you swapped them.
  const isSwapped = !isWaiting && !!tiles[pinned]?.isLocal;
  const isSmall = (tile: VideoCallTile) => isPair && !!tile.isLocal !== isSwapped;
  const boxes = isPair
    ? tiles.map(tile => (isSmall(tile) ? cornerBox(width, height) : full))
    : pinned >= 0
      ? pinnedBoxes(tiles.length, pinned, width, height, gap)
      : gridBoxes(tiles.length, width, height, gap);

  return (
    <div ref={ref} className="vc-stage">
      {width > 0 &&
        tiles.map((tile, index) => {
          const isPinned = index === pinned && !isPair;
          const canClick = canPin && !isWaiting && (!isPair || isSmall(tile));
          const name = tile.isLocal ? "You" : tile.name;
          return (
            <article
              key={tile.id}
              className={classnames("vc-tile", {
                "is-small": isSmall(tile),
                "is-tiny": boxes[index].width < 150,
              })}
              style={boxes[index]}
            >
              <TileMedia tile={tile} speakerMuted={speakerMuted} />
              <span className="vc-tile__name">
                {!tile.micOn && <MicOff size={12} aria-label="Muted" />}
                <span>{name}</span>
              </span>
              {hiddenCount > 0 && index === shownOthers.length - 1 && (
                <span className="vc-tile__more">+{hiddenCount + 1}</span>
              )}
              {canClick && (
                <button
                  type="button"
                  className="vc-tile__pin"
                  aria-label={isPinned ? "Show everyone the same size" : `Make ${name} large`}
                  onClick={() =>
                    setPinnedId(isPinned || (isPair && !tile.isLocal) ? null : tile.id)
                  }
                >
                  <span>
                    {isPinned ? <PinOff size={14} /> : isPair ? <Maximize2 size={14} /> : <Pin size={14} />}
                  </span>
                </button>
              )}
            </article>
          );
        })}
      {isWaiting ? (
        <Waiting
          title={title}
          photo={photo}
          groupId={chat.channelId}
          text={statusText || "Waiting for others to join"}
          isFailed={isFailed}
        />
      ) : (
        statusText && (
          <p className="vc-stage__status" role="status">
            {statusText}
          </p>
        )
      )}
    </div>
  );
};

/* ─── Controls, the same in both views ─────────────────────── */

type ControlsProps = Pick<
  VideoCallScreenProps,
  "micEnabled" | "cameraEnabled" | "onToggleMic" | "onToggleCamera" | "onEnd"
> & {
  speakerMuted: boolean;
  onToggleSpeaker: () => void;
  /** The full screen has keyboard shortcuts, which the labels mention. */
  hasKeys?: boolean;
  children?: React.ReactNode;
};

const Controls = ({
  micEnabled,
  cameraEnabled,
  speakerMuted,
  onToggleMic,
  onToggleCamera,
  onToggleSpeaker,
  onEnd,
  hasKeys,
  children,
}: ControlsProps) => {
  const toggle = (label: string, key: string, isOff: boolean, onClick: () => void, icon: React.ReactNode) => (
    <button
      type="button"
      className={classnames("vc-btn", { "is-off": isOff })}
      aria-label={label}
      data-tip={label}
      data-key={hasKeys ? key : undefined}
      onClick={onClick}
    >
      {icon}
    </button>
  );
  return (
    <div className="vc-controls">
      {toggle(
        micEnabled ? "Mute" : "Unmute",
        "M",
        !micEnabled,
        onToggleMic,
        micEnabled ? <Mic size={20} strokeWidth={1.75} aria-hidden /> : <MicOff size={20} strokeWidth={1.75} aria-hidden />,
      )}
      {toggle(
        cameraEnabled ? "Turn camera off" : "Turn camera on",
        "V",
        !cameraEnabled,
        onToggleCamera,
        cameraEnabled ? <Video size={20} strokeWidth={1.75} aria-hidden /> : <VideoOff size={20} strokeWidth={1.75} aria-hidden />,
      )}
      {toggle(
        speakerMuted ? "Turn sound on" : "Turn sound off",
        "S",
        speakerMuted,
        onToggleSpeaker,
        speakerMuted ? <VolumeX size={20} strokeWidth={1.75} aria-hidden /> : <Volume2 size={20} strokeWidth={1.75} aria-hidden />,
      )}
      {children}
      <button type="button" className="vc-btn is-end" aria-label="End call" onClick={onEnd}>
        <PhoneOff size={18} aria-hidden /> End
      </button>
    </div>
  );
};

/* ─── Side panel: chat and people ──────────────────────────── */

const useCallChat = ({ channelId, personalUserId }: VideoCallChat) => {
  const [messages, setMessages] = useState<any[] | null>(null);

  const load = useCallback(async () => {
    try {
      let data: any = null;
      if (channelId != null) data = await getChannelMessages(channelId);
      else if (personalUserId != null) data = await getChatUserConversations(personalUserId);
      setMessages(Array.isArray(data?.messages) ? data.messages : []);
    } catch {
      // The next poll tries again. The call itself must not be affected.
    }
  }, [channelId, personalUserId]);

  useEffect(() => {
    setMessages(null);
    load();
    const id = window.setInterval(load, 2500);
    return () => window.clearInterval(id);
  }, [load]);

  const send = useCallback(
    async (text: string, attachments: any[] = []) => {
      if (channelId != null) {
        await sendChannelMessage({ channel_id: channelId, text, attachments });
      } else if (personalUserId != null) {
        await sendMessage({ to_user_id: personalUserId, text, attachments });
      }
      await load();
    },
    [channelId, personalUserId, load],
  );

  return { messages, send };
};

const ChatPanel = ({
  messages,
  send,
  people,
  title,
}: ReturnType<typeof useCallChat> & { people: VideoCallTile[]; title: string }) => {
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const insertEmoji = useInsertEmoji(inputRef, draft, setDraft);
  const count = messages?.length ?? 0;

  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [count]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setIsSending(true);
    try {
      await send(text);
    } catch {
      setDraft(text);
      toast.error("Could not send your message.");
    } finally {
      setIsSending(false);
    }
  };

  const onAttachFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const kind = file.type.startsWith("image/") ? "image" : "file";
      const uploaded: any = await uploadMessageAttachment({ file, kind, name: file.name });
      await send("", uploaded?.attachment ? [uploaded.attachment] : []);
    } catch {
      toast.error("Could not send your file.");
    }
  };

  return (
    <>
      <div className="vc-chat" ref={listRef}>
        {!messages && <SkeletonMessages count={4} />}
        {messages && !count && <p className="vc-chat__empty">No messages yet.</p>}
        {(messages || []).map((message, index) => {
          const senderId = String(message.meta.sender);
          const isSame = index > 0 && String(messages![index - 1].meta.sender) === senderId;
          const person = people.find(one => String(one.id) === senderId);
          const data = message.meta.userData;
          const largeBots = onlyBots(message.text || "");
          const name = person?.isLocal
            ? "You"
            : person?.name || (data ? `${data.firstName} ${data.lastName}`.trim() : "Member");
          return (
            <div key={message.mId} className={classnames("vc-message", { "is-same": isSame })}>
              {!isSame && (
                <>
                  <Avatar name={name} photo={person?.avatar || data?.profileImage} />
                  <div className="vc-message__head">
                    <strong>{name}</strong>
                    <time>{format(new Date(message.time), "h:mm a")}</time>
                  </div>
                </>
              )}
              {message.text && <p>{largeBots ? <LargeBots bots={largeBots} /> : message.text}</p>}
              {(message.image || []).map((image: any) => (
                <img key={image.id} className="vc-message__image" src={image.downloadLink} alt="" />
              ))}
              {(message.attachments || []).map((file: any) => (
                <span key={file.id ?? file.name} className="vc-message__file">
                  <FileText size={14} aria-hidden /> <span>{file.name}</span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <form className="vc-composer" onSubmit={onSubmit}>
        <button type="button" aria-label="Attach a file" onClick={() => fileRef.current?.click()}>
          <Paperclip size={16} aria-hidden />
        </button>
        <EmojiButton onPick={insertEmoji} />
        <input
          ref={inputRef}
          type="text"
          value={draft}
          placeholder={`Message ${title}`}
          aria-label="Message"
          onChange={event => setDraft(event.target.value)}
        />
        <button type="submit" className="is-send" aria-label="Send message" disabled={!draft.trim()}>
          <SendDots isSending={isSending} />
        </button>
        <input ref={fileRef} type="file" hidden onChange={onAttachFile} />
      </form>
    </>
  );
};

const PeoplePanel = ({ people }: { people: VideoCallTile[] }) => (
  <ul className="vc-people">
    {people.map(person => (
      <li key={person.id}>
        <Avatar name={person.name} photo={person.avatar} />
        <span className="vc-people__name">
          {person.name}
          {person.isLocal && <small>You</small>}
        </span>
        {person.micOn ? (
          <Mic size={15} aria-label="Microphone on" />
        ) : (
          <MicOff size={15} className="is-off" aria-label="Muted" />
        )}
        {person.cameraOn ? (
          <Video size={16} aria-label="Camera on" />
        ) : (
          <VideoOff size={16} className="is-off" aria-label="Camera off" />
        )}
      </li>
    ))}
  </ul>
);

/* ─── The two views ────────────────────────────────────────── */

type ViewProps = VideoCallScreenProps & {
  people: VideoCallTile[];
  connectedAt: number | null;
  speakerMuted: boolean;
  onToggleSpeaker: () => void;
  /** Switches to the other view. */
  onSwitch: () => void;
};

/** A dot that is lit while the call is on, and how long it has been. */
const CallState = ({ isConnected, connectedAt, text }: { isConnected: boolean; connectedAt: number | null; text: string }) => (
  <span className={classnames("vc-state", { "is-on": isConnected })}>
    {connectedAt ? <CallTime since={connectedAt} /> : text}
  </span>
);

type Panel = "chat" | "people";

const VideoCallFullScreen = (props: ViewProps) => {
  const { title, photo, people, chat, connectedAt, isConnected, onToggleMic, onToggleCamera, onToggleSpeaker, onSwitch } =
    props;
  const [panel, setPanel] = useState<Panel | null>(() =>
    window.innerWidth >= PANEL_BESIDE_FROM ? "chat" : null,
  );
  const togglePanel = (name: Panel) => setPanel(current => (current === name ? null : name));
  const callChat = useCallChat(chat);

  // A dot on the chat button when something arrived while the chat was closed.
  const count = callChat.messages?.length ?? null;
  const [seenCount, setSeenCount] = useState<number | null>(null);
  useEffect(() => {
    if (count !== null && (panel === "chat" || seenCount === null)) setSeenCount(count);
  }, [count, panel, seenCount]);
  const hasUnread = count !== null && seenCount !== null && count > seenCount;

  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => rootRef.current?.focus(), []);

  const keys: Record<string, () => void> = {
    m: onToggleMic,
    v: onToggleCamera,
    s: onToggleSpeaker,
    c: () => togglePanel("chat"),
    p: () => togglePanel("people"),
    escape: onSwitch,
  };
  const keysRef = useRef(keys);
  keysRef.current = keys;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const key = event.key.toLowerCase();
      if (event.target instanceof HTMLInputElement) {
        // Typing a message: only Esc does something, and that is to stop typing.
        if (key === "escape") event.target.blur();
        return;
      }
      if (!keysRef.current[key]) return;
      event.preventDefault();
      keysRef.current[key]();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const panelButton = (name: Panel, label: string, key: string, icon: React.ReactNode, extra?: React.ReactNode) => (
    <button
      type="button"
      className={classnames("vc-btn", { "is-open": panel === name })}
      aria-label={label}
      aria-pressed={panel === name}
      data-tip={label}
      data-key={key}
      onClick={() => togglePanel(name)}
    >
      {icon}
      {extra}
    </button>
  );

  return createPortal(
    <div
      ref={rootRef}
      className={classnames("vc-screen", { "has-panel": panel })}
      role="dialog"
      aria-modal="true"
      aria-label={`Video call: ${title}`}
      tabIndex={-1}
    >
      <header className="vc-head">
        {chat.channelId != null ? (
          <span className="vc-head__bot">
            <GroupBot id={chat.channelId} />
          </span>
        ) : (
          <Avatar name={title} photo={photo} />
        )}
        <h1>{title}</h1>
        <CallState isConnected={isConnected} connectedAt={connectedAt} text="Video call" />
        <button
          type="button"
          className="vc-icon-btn"
          aria-label="Back to the small window"
          title="Back to the small window (Esc)"
          onClick={onSwitch}
        >
          <Minimize2 size={17} aria-hidden />
        </button>
      </header>

      <main className="vc-main">
        <CallStage {...props} canPin />
      </main>

      <footer className="vc-foot">
        <Controls {...props} hasKeys>
          <span className="vc-controls__line" aria-hidden />
          {panelButton(
            "chat",
            "Chat",
            "C",
            <MessageSquare size={20} strokeWidth={1.75} aria-hidden />,
            hasUnread && <span className="vc-btn__dot" aria-label="New messages" />,
          )}
          {panelButton(
            "people",
            "People",
            "P",
            <Users size={20} strokeWidth={1.75} aria-hidden />,
            <span className="vc-btn__count">{people.length}</span>,
          )}
        </Controls>
      </footer>

      {panel && (
        <aside className="vc-panel" aria-label={panel === "chat" ? "Chat" : "People"}>
          <div className="vc-panel__tabs">
            {(["chat", "people"] as const).map(name => (
              <button
                key={name}
                type="button"
                aria-pressed={panel === name}
                className={classnames({ "is-active": panel === name })}
                onClick={() => setPanel(name)}
              >
                {name === "chat" ? "Chat" : `People ${people.length}`}
              </button>
            ))}
            <button type="button" className="vc-icon-btn" aria-label="Close panel" onClick={() => setPanel(null)}>
              <X size={16} aria-hidden />
            </button>
          </div>
          {panel === "chat" ? (
            <ChatPanel {...callChat} people={people} title={title} />
          ) : (
            <PeoplePanel people={people} />
          )}
        </aside>
      )}
    </div>,
    document.body,
  );
};

const WINDOW_MARGIN = 24;

/** Keeps the window fully on screen, however it was dragged or the browser was resized. */
const clampToWindow = (x: number, y: number, box: DOMRect) => {
  const minX = WINDOW_MARGIN + box.width - window.innerWidth;
  const minY = WINDOW_MARGIN + box.height - window.innerHeight;
  return {
    x: Math.min(0, Math.max(minX, x)),
    y: Math.min(0, Math.max(minY, y)),
  };
};

/** The view a call opens in: a small window over the app, which can be dragged anywhere. */
const VideoCallWindow = (props: ViewProps) => {
  const { title, people, isConnected, connectedAt, onSwitch } = props;
  const rootRef = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ pointerX: number; pointerY: number; x: number; y: number } | null>(null);
  const isGroup = people.filter(person => !person.isLocal).length > 1;

  useEffect(() => {
    const onResize = () => {
      if (rootRef.current) {
        const box = rootRef.current.getBoundingClientRect();
        setOffset(current => clampToWindow(current.x, current.y, box));
      }
    };
    // Also when the window itself grows, such as when a second person joins.
    const observer = new ResizeObserver(onResize);
    if (rootRef.current) observer.observe(rootRef.current);
    window.addEventListener("resize", onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerX: event.clientX, pointerY: event.clientY, ...offset };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !rootRef.current) return;
    const start = drag.current;
    const box = rootRef.current.getBoundingClientRect();
    setOffset(
      clampToWindow(
        start.x + event.clientX - start.pointerX,
        start.y + event.clientY - start.pointerY,
        box,
      ),
    );
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  return createPortal(
    <div
      ref={rootRef}
      className={classnames("vc-float", { "is-group": isGroup })}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      role="dialog"
      aria-label={`Video call: ${title}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="vc-float__head">
        <strong>{title}</strong>
        <CallState isConnected={isConnected} connectedAt={connectedAt} text="Video call" />
        <button
          type="button"
          className="vc-icon-btn"
          aria-label="Open full screen"
          title="Open full screen"
          onClick={onSwitch}
        >
          <Maximize2 size={17} aria-hidden />
        </button>
      </div>
      <CallStage {...props} max={6} />
      <Controls {...props} />
    </div>,
    document.body,
  );
};

/** A call opens in the small window. The full screen is one click away. */
const VideoCallScreen = (props: VideoCallScreenProps) => {
  const { mainTile, stripTiles, isConnected } = props;
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  useEffect(() => {
    if (isConnected) setConnectedAt(current => current ?? Date.now());
  }, [isConnected]);

  const people = useMemo(
    () => [...(mainTile ? [mainTile] : []), ...stripTiles],
    [mainTile, stripTiles],
  );
  const View = isFullScreen ? VideoCallFullScreen : VideoCallWindow;
  return (
    <View
      {...props}
      people={people}
      connectedAt={connectedAt}
      speakerMuted={speakerMuted}
      onToggleSpeaker={() => setSpeakerMuted(value => !value)}
      onSwitch={() => setIsFullScreen(value => !value)}
    />
  );
};

export default VideoCallScreen;
