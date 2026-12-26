import React, { useEffect, useLayoutEffect, useRef, useCallback, useState } from "react";
import { differenceInCalendarDays, format, isSameDay, isToday, isYesterday } from "date-fns";

// hooks
import { useRedux } from "../../../hooks/index";

// hooks
import { useProfile } from "../../../hooks";
import { createSelector } from "reselect";
// components
import AppSimpleBar from "../../../components/AppSimpleBar";
import Loader from "../../../components/Loader";
import Message from "./Message";
import { isChatPeerMuted } from "../../../helpers/chatMute";
import { playReceiveSound, playSendSound } from "../../../helpers/chatSounds";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import typingDots from "../../../assets/images/omega/typing-dots.svg";
import pinIcon from "../../../assets/images/omega/pin.svg";
import {
  animateMessageIn,
  animateTypingIn,
  settleList,
  slideListUp,
} from "./messageAnimations";
// import Day from "./Day";

// interface
import { MessagesTypes } from "../../../data/messages";
import ForwardModal from "../../../components/ForwardModal";

// actions
import { forwardMessage, deleteImage } from "../../../redux/actions";
/** Like iMessage: a new time label and bubble group after an hour of silence. */
const TIME_LABEL_GAP_MS = 60 * 60 * 1000;

const formatTimeLabel = (time: string | number | Date) => {
  const date = new Date(time);
  // Each run of messages carries its own time, so this label only names the day.
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), date) < 7) return format(date, "EEEE");
  return format(date, "MMM d, yyyy");
};

const isNewDay = (earlier?: MessagesTypes, later?: MessagesTypes) =>
  !earlier || !later || !isSameDay(new Date(earlier.time), new Date(later.time));

const gapIsLong = (earlier?: MessagesTypes, later?: MessagesTypes) =>
  !earlier ||
  !later ||
  new Date(later.time).getTime() - new Date(earlier.time).getTime() >= TIME_LABEL_GAP_MS;

export type TypingUser = {
  id: string | number;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
};

/** The three pulsing dots, in a bubble with iMessage's two little tail circles. */
const TypingIndicator = ({ user, showSender }: { user: TypingUser; showSender: boolean }) => {
  const bubbleRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (bubbleRef.current) animateTypingIn(bubbleRef.current);
  }, []);
  const name = `${user.firstName} ${user.lastName}`.trim();
  return (
    <li className="imsg-typing-row om-typing-row" aria-live="polite">
      <div className="conversation-list">
        <div className="chat-avatar">
          <img src={user.profileImage || imagePlaceholder} alt="" />
        </div>
        <div className="user-chat-content">
          {showSender && <div className="om-msg-sender">{name}</div>}
          <div ref={bubbleRef} className="om-typing" role="status" aria-label={`${name} is typing`}>
            <img src={typingDots} alt="" width={50} height={28} />
          </div>
        </div>
      </div>
    </li>
  );
};

const pinnedPreview = (message: MessagesTypes) =>
  message.text || (message.image?.length ? "Photo" : "Attachment");

/**
 * One pinned message at a time, above the chat. Clicking it scrolls to that message and
 * moves on to the next pin, so several pins cycle in place instead of stacking up.
 */
const PinnedBar = ({
  messages,
  senderName,
  onUnpin,
  listRef,
}: {
  messages: MessagesTypes[];
  senderName: (message: MessagesTypes) => string;
  onUnpin: (messageId: string | number) => void;
  listRef: React.RefObject<HTMLUListElement>;
}) => {
  const [index, setIndex] = useState(0);
  const current = messages[Math.min(index, messages.length - 1)];
  const total = messages.length;
  const position = Math.min(index, total - 1) + 1;
  const name = senderName(current);

  const jump = () => {
    const row = listRef.current?.querySelector<HTMLElement>(
      `li[data-mid="${CSS.escape(String(current.mId))}"]`,
    );
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      const bubble = row.querySelector<HTMLElement>(".ctext-wrap-content");
      if (bubble) {
        bubble.classList.remove("om-pin-flash");
        void bubble.offsetWidth;
        bubble.classList.add("om-pin-flash");
      }
    }
    setIndex(i => (i + 1) % total);
  };

  return (
    <div className="om-pinned">
      <button type="button" className="om-pinned__main" onClick={jump} title="Go to pinned message">
        {total > 1 && (
          <span className="om-pinned__track" aria-hidden="true">
            {messages.slice(0, 4).map((m, i) => (
              <i key={m.mId} className={i === (position - 1) % 4 ? "is-active" : undefined} />
            ))}
          </span>
        )}
        <span className="om-pinned__icon">
          <span
            className="om-pinned__glyph"
            style={{ WebkitMaskImage: `url("${pinIcon}")`, maskImage: `url("${pinIcon}")` }}
          />
        </span>
        <span className="om-pinned__text">
          <span className="om-pinned__label">
            Pinned message{total > 1 && <span className="om-pinned__count"> {position} of {total}</span>}
          </span>
          <span className="om-pinned__preview">
            {name && <strong>{name}: </strong>}
            {pinnedPreview(current)}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="om-pinned__close"
        aria-label="Unpin message"
        title="Unpin"
        onClick={() => {
          onUnpin(current.mId);
          setIndex(0);
        }}
      >
        <i className="bx bx-x" />
      </button>
    </div>
  );
};

interface ConversationProps {
  typingUsers?: TypingUser[];
  chatUserConversations: any;
  chatUserDetails: any;
  onDelete: (messageId: string | number) => any;
  onTogglePin: (messageId: string | number) => void;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  isChannel: boolean;
}
const Conversation = ({
  typingUsers = [],
  chatUserDetails,
  chatUserConversations,
  onDelete,
  onTogglePin,
  onSetReplyData,
  isChannel,
}: ConversationProps) => {
  // global store
  const { dispatch, useAppSelector } = useRedux();

  const { userProfile } = useProfile();

  const errorData = createSelector(
    (state : any) => state.Chats,
    (state) => ({
      getUserConversationsLoading: state.getUserConversationsLoading,
      isMessageForwarded: state.isMessageForwarded,
    })
  );
  // Inside your component
  const { getUserConversationsLoading,isMessageForwarded } = useAppSelector(errorData);

  const messages =
    chatUserConversations.messages && chatUserConversations.messages.length
      ? chatUserConversations.messages
      : [];
  const pinnedMessages = messages.filter((message: MessagesTypes) => message.isPinned);
  const pinnedSenderName = (message: MessagesTypes): string => {
    if (isMine(message)) return "You";
    if (!isChannel) return chatUserDetails?.firstName || "";
    const member = (chatUserDetails?.members || []).find(
      (m: any) => String(m.id ?? m.userId) === String(message.meta.sender),
    );
    return member?.firstName || member?.name || "";
  };

  // Only messages that arrive while a chat is open animate. Everything present when
  // the chat first loads (or when switching chats) is marked as already seen.
  const seenMessagesRef = useRef<{ chatId: unknown; ids: Set<unknown> }>({
    chatId: null,
    ids: new Set(),
  });
  const listRef = useRef<HTMLUListElement>(null);
  // New messages from this render, plus where the last old row sat on screen before
  // React updated the DOM, so the layout effect can spring the list from that spot.
  const pendingEntranceRef = useRef<{
    messages: MessagesTypes[];
    anchor: Element | null;
    anchorTop: number;
  } | null>(null);
  const entranceHandledRef = useRef(false);
  const chatId = chatUserConversations.userId ?? null;
  if (seenMessagesRef.current.chatId !== chatId || seenMessagesRef.current.ids.size === 0) {
    seenMessagesRef.current = {
      chatId,
      ids: new Set(messages.map((m: MessagesTypes) => m.mId)),
    };
  } else {
    const arrived = messages.filter(
      (m: MessagesTypes) => !seenMessagesRef.current.ids.has(m.mId),
    );
    if (arrived.length) {
      arrived.forEach((m: MessagesTypes) => seenMessagesRef.current.ids.add(m.mId));
      const anchor = listRef.current?.querySelector("li.chat-list:last-of-type") ?? null;
      pendingEntranceRef.current = {
        messages: arrived,
        anchor,
        anchorTop: anchor?.getBoundingClientRect().top ?? 0,
      };
    }
  }

  const myUserId = userProfile?.id ?? userProfile?.uid;
  const isMine = (message?: MessagesTypes) =>
    !!message && myUserId != null && message.meta.sender + "" === myUserId + "";
  const lastMineIndex = messages.reduce(
    (last: number, message: MessagesTypes, index: number) => (isMine(message) ? index : last),
    -1,
  );

  const ref = useRef<any>();
  const shouldStickToBottomRef = useRef(true);
  const previousMessageCountRef = useRef(0);

  const getScrollHost = useCallback(() => {
    return ref?.current?.getScrollElement?.() as HTMLElement | undefined;
  }, []);

  const isNearBottom = useCallback((el: HTMLElement, threshold = 100) => {
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    return distanceFromBottom <= threshold;
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const host = getScrollHost();
    if (!host) return;
    host.scrollTo({ top: host.scrollHeight, behavior });
  }, [getScrollHost]);

  useEffect(() => {
    if (ref && ref.current) {
      ref.current.recalculate();
    }
  }, []);

  useEffect(() => {
    const host = getScrollHost();
    if (!host) return;

    const onScroll = () => {
      shouldStickToBottomRef.current = isNearBottom(host);
    };

    // Initialize from current viewport position.
    onScroll();
    host.addEventListener("scroll", onScroll);
    return () => {
      host.removeEventListener("scroll", onScroll);
    };
  }, [getScrollHost, isNearBottom]);

  // Runs before the browser paints, so the new row never flashes in its final spot.
  useLayoutEffect(() => {
    const pending = pendingEntranceRef.current;
    pendingEntranceRef.current = null;
    const host = getScrollHost();
    const list = listRef.current;
    if (!pending || !host || !list) return;

    const newest = pending.messages[pending.messages.length - 1];

    // Plays even if someone has scrolled up, as the message has still arrived.
    if (isMine(newest)) playSendSound();
    else if (!isChatPeerMuted(chatId)) playReceiveSound();

    if (!shouldStickToBottomRef.current && !isMine(newest)) return;

    // Jump to the final position, then animate from where things visibly were.
    settleList(list);
    host.scrollTop = host.scrollHeight;
    const anchorMoved = pending.anchor
      ? pending.anchorTop - pending.anchor.getBoundingClientRect().top
      : 0;

    pending.messages.forEach(message => {
      const row = list.querySelector<HTMLElement>(
        `li[data-mid="${CSS.escape(String(message.mId))}"]`,
      );
      if (row) animateMessageIn(row, isMine(message));
    });
    entranceHandledRef.current = true;
    slideListUp(list, anchorMoved, () => {
      // The offset briefly inflates the scroll height, which reads as "scrolled up".
      shouldStickToBottomRef.current = true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  // A different chat opens at its newest message, even if it has fewer messages than the last one.
  useLayoutEffect(() => {
    previousMessageCountRef.current = 0;
    shouldStickToBottomRef.current = true;
  }, [chatId]);

  // Stays at the newest message when the chat changes size while you're at the bottom:
  // images loading, the keyboard opening, or the message box growing.
  useEffect(() => {
    const host = getScrollHost();
    const list = listRef.current;
    if (!host || !list || typeof ResizeObserver === "undefined") return undefined;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      if (!shouldStickToBottomRef.current) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        host.scrollTop = host.scrollHeight;
      });
    });
    observer.observe(host);
    observer.observe(list);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [getScrollHost]);

  // Keeps the typing bubble in view, unless someone has scrolled up to read.
  const isSomeoneTyping = typingUsers.length > 0;
  useEffect(() => {
    if (isSomeoneTyping && shouldStickToBottomRef.current) scrollToBottom("smooth");
  }, [isSomeoneTyping, scrollToBottom]);

  useEffect(() => {
    if (!chatUserConversations.messages) return;
    if (ref?.current) {
      ref.current.recalculate();
    }

    const currentCount = messages.length;
    const hasNewMessage = currentCount > previousMessageCountRef.current;
    const lastMessage = currentCount > 0 ? messages[currentCount - 1] : null;
    const myId = userProfile?.id ?? userProfile?.uid;
    const lastMessageFromMe =
      !!lastMessage && myId != null && String(lastMessage.meta.sender) === String(myId);

    const entranceHandled = entranceHandledRef.current;
    entranceHandledRef.current = false;
    if (
      !entranceHandled &&
      (previousMessageCountRef.current === 0 ||
        (hasNewMessage && (shouldStickToBottomRef.current || lastMessageFromMe)))
    ) {
      scrollToBottom(previousMessageCountRef.current === 0 ? "auto" : "smooth");
    }

    previousMessageCountRef.current = currentCount;
  }, [chatUserConversations.messages, messages, scrollToBottom, userProfile?.id, userProfile?.uid]);

  /*
  forward message
  */
  const [forwardData, setForwardData] = useState<
    null | MessagesTypes | undefined
  >();
  const [isOpenForward, setIsOpenForward] = useState<boolean>(false);
  const onOpenForward = (message: MessagesTypes) => {
    setForwardData(message);
    setIsOpenForward(true);
  };
  const onCloseForward = () => {
    setIsOpenForward(false);
  };

  const onForwardMessage = (data: any) => {
    const params = {
      contacts: data.contacts,
      message: data.message,
      forwardedMessage: forwardData,
    };
    dispatch(forwardMessage(params));
  };
  useEffect(() => {
    if (isMessageForwarded) {
      setIsOpenForward(false);
    }
  }, [isMessageForwarded]);

  /*
  image delete
  */
  const onDeleteImage = (
    messageId: string | number,
    imageId: string | number
  ) => {
    dispatch(deleteImage(chatUserDetails.id, messageId, imageId));
  };
  return (
    <AppSimpleBar
      scrollRef={ref}
      className="chat-conversation p-3 p-lg-4 positin-relative"
    >
      {getUserConversationsLoading && <Loader />}
      {pinnedMessages.length > 0 && (
        <PinnedBar
          messages={pinnedMessages}
          senderName={pinnedSenderName}
          onUnpin={onTogglePin}
          listRef={listRef}
        />
      )}
      <ul
        ref={listRef}
        className="list-unstyled chat-conversation-list"
        id="chat-conversation-list"
      >
        {(messages || []).map((message: MessagesTypes, index: number) => {
          const previous: MessagesTypes | undefined = messages[index - 1];
          const next: MessagesTypes | undefined = messages[index + 1];
          const showTimeLabel = isNewDay(previous, message);
          return (
            <React.Fragment key={message.mId}>
              {showTimeLabel && (
                <li className="imsg-time-label om-day"><span>{formatTimeLabel(message.time)}</span></li>
              )}
              <Message
                message={message}
                chatUserDetails={chatUserDetails}
                onDelete={onDelete}
                onTogglePin={onTogglePin}
                onSetReplyData={onSetReplyData}
                isFromMe={isMine(message)}
                onOpenForward={onOpenForward}
                isChannel={isChannel}
                onDeleteImage={onDeleteImage}
                isGroupStart={
                  showTimeLabel ||
                  previous?.meta.sender !== message.meta.sender ||
                  gapIsLong(previous, message)
                }
                isGroupEnd={
                  !next ||
                  next.meta.sender !== message.meta.sender ||
                  gapIsLong(message, next)
                }
                isLatestFromMe={index === lastMineIndex}
              />
            </React.Fragment>
          );
        })}
        {typingUsers[0] && <TypingIndicator user={typingUsers[0]} showSender={isChannel} />}
        {/*  <Day /> */}
      </ul>
      {isOpenForward && (
        <ForwardModal
          isOpen={isOpenForward}
          onClose={onCloseForward}
          forwardData={forwardData}
          chatUserDetails={chatUserDetails}
          onForward={onForwardMessage}
        />
      )}
    </AppSimpleBar>
  );
};

export default Conversation;
