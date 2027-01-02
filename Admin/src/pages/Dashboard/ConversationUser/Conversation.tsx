import React, { useEffect, useLayoutEffect, useRef, useCallback, useState } from "react";
import { differenceInCalendarDays, format, isSameDay, isToday, isYesterday } from "date-fns";

// hooks
import { useRedux } from "../../../hooks/index";

// hooks
import { useProfile } from "../../../hooks";
import { createSelector } from "reselect";
// components
import AppSimpleBar from "../../../components/AppSimpleBar";
import { SkeletonMessages } from "../../../components/Skeleton";
import Message from "./Message";
import { isChatPeerMuted } from "../../../helpers/chatMute";
import { playReceiveSound, playSendSound } from "../../../helpers/chatSounds";
import imagePlaceholder from "../../../assets/images/users/user-dummy-img.jpg";
import TypingDots from "../../../components/TypingDots";
import {
  animateMessageIn,
  animateTypingIn,
  settleList,
  slideListUp,
} from "./messageAnimations";
import PinnedBar from "./PinnedBar";

// interface
import { MessagesTypes } from "../../../data/messages";
import ForwardModal from "../../../components/ForwardModal";

// actions
import { forwardMessage } from "../../../redux/actions";
/** After this much silence the same person gets their photo, name and time again. */
const GROUP_GAP_MS = 10 * 60 * 1000;

const formatTimeLabel = (time: string | number | Date) => {
  const date = new Date(time);
  // Each run of messages carries its own time, so this label only names the day.
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  if (differenceInCalendarDays(new Date(), date) < 7) return format(date, "EEEE");
  return format(date, "MMM d, yyyy");
};

const pinTime = (message: MessagesTypes) => new Date(message.pinnedAt || message.time).getTime();

const isNewDay = (earlier?: MessagesTypes, later?: MessagesTypes) =>
  !earlier || !later || !isSameDay(new Date(earlier.time), new Date(later.time));

const gapIsLong = (earlier?: MessagesTypes, later?: MessagesTypes) =>
  !earlier ||
  !later ||
  new Date(later.time).getTime() - new Date(earlier.time).getTime() >= GROUP_GAP_MS;

export type TypingUser = {
  id: string | number;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
};

/** "Rohan is typing", laid out like the message that is about to arrive: under their last one if it `continues` it. */
const TypingIndicator = ({ user, continues }: { user: TypingUser; continues: boolean }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (rowRef.current) animateTypingIn(rowRef.current);
  }, []);
  const name = `${user.firstName} ${user.lastName}`.trim();
  return (
    <li className={continues ? "om-msg" : "om-msg is-start"} aria-live="polite">
      <div className="om-msg__row" ref={rowRef}>
        <div className="om-msg__gutter">
          {!continues && <img src={user.profileImage || imagePlaceholder} alt="" />}
        </div>
        <div className="om-msg__body" role="status" aria-label={`${name} is typing`}>
          {!continues && (
            <div className="om-msg__head">
              <span className="om-msg__name">{name}</span>
            </div>
          )}
          <div className="om-msg__typing">
            <TypingDots variant="bubble" />
          </div>
        </div>
      </div>
    </li>
  );
};

interface ConversationProps {
  typingUsers?: TypingUser[];
  chatUserConversations: any;
  chatUserDetails: any;
  onDelete: (messageId: string | number) => any;
  onTogglePin: (messageId: string | number) => void;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  /** The message being answered in the message box, if any. */
  replyingToId?: string | number;
  isPinListOpen: boolean;
  onTogglePinList: (isOpen: boolean) => void;
  isChannel: boolean;
  /** The messages of this chat are on their way. */
  isLoading?: boolean;
}
const Conversation = ({
  typingUsers = [],
  chatUserDetails,
  chatUserConversations,
  onDelete,
  onTogglePin,
  onSetReplyData,
  replyingToId,
  isPinListOpen,
  onTogglePinList,
  isChannel,
  isLoading,
}: ConversationProps) => {
  // global store
  const { dispatch, useAppSelector } = useRedux();

  const { userProfile } = useProfile();

  const errorData = createSelector(
    (state : any) => state.Chats,
    (state) => ({
      isMessageForwarded: state.isMessageForwarded,
    })
  );
  // Inside your component
  const { isMessageForwarded } = useAppSelector(errorData);

  const messages =
    chatUserConversations.messages && chatUserConversations.messages.length
      ? chatUserConversations.messages
      : [];
  const lastMessage: MessagesTypes = messages[messages.length - 1];
  // Newest pin first.
  const pinnedMessages: MessagesTypes[] = messages
    .filter((message: MessagesTypes) => message.isPinned)
    .sort((a: MessagesTypes, b: MessagesTypes) => pinTime(b) - pinTime(a));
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
      const anchor = Array.from(listRef.current?.querySelectorAll("li[data-mid]") ?? []).pop() ?? null;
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
      if (row) animateMessageIn(row);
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

  return (
    <>
      {/* Under the chat header, outside the scrolling messages. */}
      <PinnedBar
        key={chatId}
        messages={pinnedMessages}
        senderName={pinnedSenderName}
        onUnpin={onTogglePin}
        isListOpen={isPinListOpen}
        onToggleList={onTogglePinList}
      />
      <AppSimpleBar
      scrollRef={ref}
      className="chat-conversation om-thread"
    >
      {isLoading && <SkeletonMessages />}
      <ul
        ref={listRef}
        className="om-thread__list"
        id="chat-conversation-list"
      >
        {(messages || []).map((message: MessagesTypes, index: number) => {
          const previous: MessagesTypes | undefined = messages[index - 1];
          const showTimeLabel = isNewDay(previous, message);
          return (
            <React.Fragment key={message.mId}>
              {showTimeLabel && (
                <li className="om-thread__day"><span>{formatTimeLabel(message.time)}</span></li>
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
                isGroupStart={
                  showTimeLabel ||
                  previous?.meta.sender !== message.meta.sender ||
                  gapIsLong(previous, message)
                }
                isReplying={String(message.mId) === String(replyingToId)}
                isLatestFromMe={index === lastMineIndex}
              />
            </React.Fragment>
          );
        })}
        {typingUsers[0] && <TypingIndicator
            user={typingUsers[0]}
            continues={
              String(lastMessage?.meta.sender) === String(typingUsers[0].id) &&
              Date.now() - new Date(lastMessage.time).getTime() < GROUP_GAP_MS
            }
          />}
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
    </>
  );
};

export default Conversation;
