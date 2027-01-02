import React, { useEffect, useMemo, useRef, useState } from "react";

import { useRedux } from "../../../hooks/index";
import { createSelector } from "reselect";
import {
  toggleUserDetailsTab,
  deleteMessage,
  deleteUserMessages,
  toggleArchiveContact,
  setChatUserConversations,
  getChannels,
  getDirectMessages,
  getFavourites,
} from "../../../redux/actions";

import { useIsSwitchingChat, useProfile } from "../../../hooks";
import { isDemoMode } from "../../../demo";

import UserHead from "./UserHead";
import Conversation, { TypingUser } from "./Conversation";
import { typingKey, useTyping } from "../../../helpers/typingStore";
import ChatInputSection from "./ChatInputSection/index";

import { MessagesTypes } from "../../../data/messages";
import {
  isChatPeerMuted,
  toggleMuteChatPeer,
} from "../../../helpers/chatMute";
import {
  showErrorNotification,
  showSuccessNotification,
  showUndoNotification,
} from "../../../helpers/notifications";
import {
  getChatUserConversations as getChatUserConversationsApi,
  sendMessage as sendMessageApi,
  uploadMessageAttachment,
  getChannelMessages as getChannelMessagesApi,
  sendChannelMessage as sendChannelMessageApi,
  toggleMessagePin as toggleMessagePinApi,
  toggleChannelMessagePin as toggleChannelMessagePinApi,
} from "../../../api/chats";

interface IndexProps {
  isChannel: boolean;
}

// Often enough in the demo for its typing bubble to appear promptly.
const POLL_MS = isDemoMode ? 700 : 2000;

const NO_MESSAGES: MessagesTypes[] = [];
const NO_CONVERSATION = {};

const Index = ({ isChannel }: IndexProps) => {
  const { dispatch, useAppSelector } = useRedux();

  const errorData = createSelector(
    (state: any) => state.Chats,
    state => ({
      chatUserDetails: state.chatUserDetails,
      chatUserConversations: state.chatUserConversations,
      isUserMessageSent: state.isUserMessageSent,
      isMessageDeleted: state.isMessageDeleted,
      isMessageForwarded: state.isMessageForwarded,
      isUserMessagesDeleted: state.isUserMessagesDeleted,
      isImageDeleted: state.isImageDeleted,
    }),
  );

  const { chatUserDetails, chatUserConversations } = useAppSelector(errorData);

  const onOpenUserDetails = () => {
    dispatch(toggleUserDetailsTab(true));
  };

  const { userProfile } = useProfile();

  const pollRef = useRef<number | null>(null);
  const lastCountRef = useRef<{ chat: string | null; count: number; isSeen: boolean }>({
    chat: null,
    count: 0,
    isSeen: false,
  });
  // The chat whose messages are here. Another chat's are never shown in its place.
  const [loadedChat, setLoadedChat] = useState<string | null>(null);
  const openChatRef = useRef<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [peerMutedNotify, setPeerMutedNotify] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingUser[]>([]);

  // IMPORTANT: use stable MySQL numeric ids for Firestore conversation ids.
  // Firebase auth uid can differ per login method and will cause each side
  // to talk in a different room.
  const myUid = useMemo(
    () => String(userProfile?.id || userProfile?.uid || ""),
    [userProfile?.id, userProfile?.uid],
  );

  const peerIdStr = useMemo(
    () => String(chatUserDetails?.id || chatUserDetails?.uid || ""),
    [chatUserDetails?.id, chatUserDetails?.uid],
  );

  // People typing here, from the live stream (the poll's `typing` covers the demo team).
  const liveTypers = useTyping(peerIdStr ? typingKey(isChannel, peerIdStr) : null);
  const allTypers = useMemo(() => {
    const seen = new Set(typingUsers.map(u => String(u.id)));
    return [...typingUsers, ...liveTypers.filter(u => !seen.has(String(u.id)))];
  }, [typingUsers, liveTypers]);
  const typingTarget = useMemo(
    () => (peerIdStr ? { isChannel, id: peerIdStr } : null),
    [isChannel, peerIdStr],
  );

  const pinnedMessages = useMemo(() => {
    const msgs = chatUserConversations?.messages;
    if (!Array.isArray(msgs)) return [];
    return msgs.filter((m: MessagesTypes) => m.isPinned);
  }, [chatUserConversations?.messages]);

  const conversationId = useMemo(() => {
    if (isChannel) {
      if (!peerIdStr) return null;
      return `channel_${peerIdStr}`;
    }
    if (!myUid || !peerIdStr) return null;
    return `dm_${[myUid, peerIdStr].sort().join("__")}`;
  }, [isChannel, myUid, peerIdStr]);

  openChatRef.current = conversationId;
  const isSwitching = useIsSwitchingChat();
  const isLoading = isSwitching || (!!conversationId && loadedChat !== conversationId && !chatError);

  const [replyData, setReplyData] = useState<
    null | MessagesTypes | undefined
  >();
  const onSetReplyData = (reply: null | MessagesTypes | undefined) => {
    setReplyData(reply);
  };
  const [isPinListOpen, setIsPinListOpen] = useState(false);
  // Both belong to the chat they were opened in.
  useEffect(() => {
    setReplyData(null);
    setIsPinListOpen(false);
  }, [conversationId]);

  const onSend = async (data: any) => {
    if (!conversationId || !myUid || !peerIdStr) return;
    const text = String(data?.text || "").trim();
    const attachments: Array<any> = [];

    try {
      for (const image of data?.images || []) {
        const uploaded: any = await uploadMessageAttachment({
          file: image,
          kind: "image",
          name: image.name,
        });
        if (uploaded?.attachment) attachments.push(uploaded.attachment);
      }

      for (const file of data?.files || []) {
        const uploaded: any = await uploadMessageAttachment({
          file,
          kind: "file",
          name: file.name,
        });
        if (uploaded?.attachment) attachments.push(uploaded.attachment);
      }

      if (data?.voice?.blob) {
        const uploaded: any = await uploadMessageAttachment({
          file: data.voice.blob,
          kind: "voice",
          name: `voice-message-${Date.now()}.${
            data.voice.blob.type?.includes("mp4") ? "m4a" : "webm"
          }`,
          duration: data.voice.duration,
        });
        if (uploaded?.attachment) attachments.push(uploaded.attachment);
      }

      if (!text && attachments.length === 0) return;
      const reply_to_id = replyData?.mId;
      if (isChannel) {
        await sendChannelMessageApi({
          channel_id: peerIdStr,
          text,
          attachments,
          reply_to_id,
        });
      } else {
        await sendMessageApi({
          to_user_id: peerIdStr,
          text,
          attachments,
          reply_to_id,
        });
      }
      setChatError(null);
      setReplyData(null);
      await loadMessages();
    } catch (e: any) {
      const msg = e?.message || "Failed to send message";
      setChatError(msg);
      // Also surface immediately since users expect feedback on send.
      // eslint-disable-next-line no-alert
      alert(msg);
      throw e;
    }
  };

  const loadMessages = async () => {
    if (!conversationId || !myUid || !peerIdStr) return;
    try {
      const data: any = isChannel
        ? await getChannelMessagesApi(peerIdStr)
        : await getChatUserConversationsApi(peerIdStr);
      if (openChatRef.current !== conversationId) return; // Another chat was opened meanwhile.
      // A new message, or my last one being seen, changes this chat's row in the list.
      const count = Array.isArray(data?.messages) ? data.messages.length : 0;
      const known = lastCountRef.current;
      const last = count ? data.messages[count - 1] : null;
      const isSeen = !isChannel && String(last?.meta?.sender) === myUid && !!last.meta.read;
      lastCountRef.current = { chat: conversationId, count, isSeen };
      if (known.chat === conversationId && (count > known.count || (isSeen && !known.isSeen))) {
        dispatch(isChannel ? getChannels() : getDirectMessages());
        if (!isChannel) dispatch(getFavourites());
      }
      dispatch(
        setChatUserConversations({
          conversationId: data?.conversationId || conversationId,
          userId: peerIdStr,
          messages: Array.isArray(data?.messages) ? data.messages : [],
        }),
      );
      // Optional in the response. Nothing shows until the backend sends it.
      setTypingUsers(Array.isArray(data?.typing) ? data.typing : []);
      setLoadedChat(conversationId);
      setChatError(null);
    } catch (e: any) {
      if (openChatRef.current !== conversationId) return;
      setChatError(e?.message || String(e) || "Failed to load messages");
    }
  };

  // Poll backend for conversation updates.
  useEffect(() => {
    if (!conversationId || !myUid || !peerIdStr) return;

    if (pollRef.current) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    setChatError(null);
    setTypingUsers([]);
    loadMessages();

    pollRef.current = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadMessages();
      }
    }, POLL_MS);

    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, myUid, peerIdStr, isChannel]);

  useEffect(() => {
    setPeerMutedNotify(isChatPeerMuted(peerIdStr));
  }, [peerIdStr]);

  const onDeleteMessage = (messageId: string | number) => {
    dispatch(deleteMessage(chatUserDetails.id, messageId));
  };

  const conversationsRef = useRef(chatUserConversations);
  conversationsRef.current = chatUserConversations;

  /** Pins or unpins. Shown at once, and put back if the server refuses. */
  const onTogglePinMessage = async (messageId: string | number, isUndo = false) => {
    if (!peerIdStr) return;
    const isSame = (message: MessagesTypes) => String(message.mId) === String(messageId);
    const isPinnedNow = !!conversationsRef.current?.messages?.find(isSame)?.isPinned;
    const showPinned = (isPinned: boolean) => {
      const open = conversationsRef.current;
      if (openChatRef.current !== conversationId || !Array.isArray(open?.messages)) return;
      dispatch(
        setChatUserConversations({
          ...open,
          messages: open.messages.map((message: MessagesTypes) =>
            isSame(message)
              ? { ...message, isPinned, pinnedAt: isPinned ? new Date().toISOString() : null }
              : message,
          ),
        }),
      );
    };

    const willPin = isUndo || !isPinnedNow;
    showPinned(willPin);
    try {
      if (isChannel) {
        await toggleChannelMessagePinApi({ channel_id: peerIdStr, message_id: messageId });
      } else {
        await toggleMessagePinApi({ with_user_id: peerIdStr, message_id: messageId });
      }
      if (!willPin) {
        showUndoNotification("Message unpinned", () => onTogglePinMessage(messageId, true));
      }
      await loadMessages();
    } catch {
      showPinned(!willPin);
      showErrorNotification(willPin ? "Couldn't pin the message. Try again." : "Couldn't unpin the message. Try again.");
    }
  };

  const onDeleteUserMessages = () => {
    if (chatUserDetails?.id == null || isChannel) return;
    // eslint-disable-next-line no-alert
    if (
      !window.confirm(
        "Delete every message in this chat, for both of you? This cannot be undone.",
      )
    ) {
      return;
    }
    dispatch(deleteUserMessages(chatUserDetails.id));
  };

  const onToggleArchive = () => {
    if (isChannel) return;
    dispatch(toggleArchiveContact(chatUserDetails.id));
  };

  const onToggleMute = () => {
    if (!peerIdStr) return;
    const next = toggleMuteChatPeer(peerIdStr);
    setPeerMutedNotify(next);
    showSuccessNotification(
      next
        ? "Notifications muted for this chat"
        : "Notifications unmuted for this chat",
    );
  };

  return (
    <>
      <UserHead
        chatUserDetails={chatUserDetails}
        currentUser={userProfile}
        pinnedMessages={isLoading ? NO_MESSAGES : pinnedMessages}
        isLoading={isSwitching}
        onOpenPinned={() => setIsPinListOpen(true)}
        onOpenUserDetails={onOpenUserDetails}
        onDelete={onDeleteUserMessages}
        isChannel={isChannel}
        onToggleArchive={onToggleArchive}
        isMuted={peerMutedNotify}
        onToggleMute={onToggleMute}
      />
      <Conversation
        typingUsers={allTypers}
        chatUserConversations={isLoading ? NO_CONVERSATION : chatUserConversations}
        isLoading={isLoading}
        chatUserDetails={chatUserDetails}
        onDelete={onDeleteMessage}
        onTogglePin={onTogglePinMessage}
        onSetReplyData={onSetReplyData}
        replyingToId={replyData?.mId}
        isPinListOpen={isPinListOpen && !isLoading}
        onTogglePinList={setIsPinListOpen}
        isChannel={isChannel}
      />
      <ChatInputSection
        onSend={onSend}
        replyData={replyData}
        onSetReplyData={onSetReplyData}
        chatUserDetails={chatUserDetails}
        disabled={!!chatError || isSwitching}
        disabledReason={chatError || undefined}
        typingTarget={typingTarget}
      />
    </>
  );
};

export default Index;
