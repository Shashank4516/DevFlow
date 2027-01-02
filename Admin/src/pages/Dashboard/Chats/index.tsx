import React, { useEffect, useMemo, useRef, useState } from "react";
import { createSelector } from "reselect";
// hooks
import { useIsFirstChatsLoad, useProfile, useRedux } from "../../../hooks/index";

// actions
import {
  getFavourites,
  getDirectMessages,
  getChannels,
  createChannel,
  changeSelectedChat,
  getChatUserDetails,
  setChatUserDetails,
  getChatUserConversations,
  getChannelDetails,
  getArchiveContact,
  readConversation,
  toggleFavouriteContact,
  toggleArchiveContact,
} from "../../../redux/actions";

// interfaces
import { CreateChannelPostData } from "../../../redux/actions";

// components
import AppSimpleBar from "../../../components/AppSimpleBar";
import ProfileButton from "../../../components/ProfileButton";
import AddGroupModal from "../../../components/AddGroupModal";
import { SkeletonRows } from "../../../components/Skeleton";

import ChatUser from "./ChatUser";
import ChatChannel from "./ChatChannel";
import classnames from "classnames";
import { Plus, Search, X } from "lucide-react";

/** What the list shows. Archived chats are a tab of their own, so they are never more than a click away. */
type ChatTab = "all" | "direct" | "groups" | "archived";
const CHAT_TABS: { id: ChatTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "direct", label: "Direct" },
  { id: "groups", label: "Groups" },
  { id: "archived", label: "Archived" },
];

/** The chat that was open last, per signed-in user, so the portal reopens it. */
const lastChatKey = (userId: string | number) => `devflow_last_chat_${userId}`;
type LastChat = { id: string | number; isChannel: boolean };
const readLastChat = (userId: string | number): LastChat | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(lastChatKey(userId)) || "null");
    return saved && saved.id != null ? saved : null;
  } catch {
    return null;
  }
};
// How long to wait for the saved chat to show up in the lists before opening the newest one.
const RESTORE_WAIT_MS = 2500;

interface IndexProps {}
const Index = (props: IndexProps) => {
  // global store
  const { dispatch, useAppSelector } = useRedux();

  const errorData = createSelector(
    (state : any) => state.Contacts,
    (props : any) => props.Chats,
    (state,props) => ({
        favourites: props.favourites,
        directMessages: props.directMessages,
        channels: props.channels,
        isChannelCreated: props.isChannelCreated,
        createChannelLoading: props.createChannelLoading,
        selectedChat: props.selectedChat,
        isFavouriteContactToggled: props.isFavouriteContactToggled,
        archiveContacts: props.archiveContacts,
        isContactArchiveToggled: props.isContactArchiveToggled,
        chatUserDetails:props.chatUserDetails,
    })
  );

  // Inside your component
  const {favourites, directMessages, channels, isChannelCreated, createChannelLoading, selectedChat, isFavouriteContactToggled,
    archiveContacts, isContactArchiveToggled, chatUserDetails} = useAppSelector(errorData);
  
  // get data

  useEffect(() => {
    dispatch(getFavourites());
    dispatch(getDirectMessages());
    dispatch(getChannels());
  }, [dispatch]);
  useEffect(() => {
    if (isFavouriteContactToggled) {
      dispatch(getFavourites());
      dispatch(getDirectMessages());
    }
  }, [dispatch, isFavouriteContactToggled]);

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ChatTab>("all");

  /*
  channel creation handeling
  */
  const [isOpenCreateChannel, setIsOpenCreateChannel] =
    useState<boolean>(false);
  const openCreateChannelModal = () => {
    setIsOpenCreateChannel(true);
  };
  const closeCreateChannelModal = () => {
    newGroupRef.current = null;
    setIsOpenCreateChannel(false);
  };
  // The group being created, so it can be opened once it shows up in the list.
  const newGroupRef = useRef<{ name: string; known: Set<string> } | null>(null);
  const onCreateChannel = (channelData: CreateChannelPostData) => {
    newGroupRef.current = {
      name: channelData.name,
      known: new Set((channels || []).map((c: any) => String(c.id))),
    };
    dispatch(createChannel(channelData));
  };
  useEffect(() => {
    if (isChannelCreated) {
      setIsOpenCreateChannel(false);
      dispatch(getChannels());
    }
  }, [dispatch, isChannelCreated]);

  /*
  select chat handeling :
    get conversations
    get chat user details
  */

  const onSelectChat = (id: string | number, isChannel?: boolean) => {
    if (isChannel) {
      dispatch(getChannelDetails(id));
      dispatch(changeSelectedChat(id));
      return;
    } else {
      // Prefer using the already-loaded user object so the header has profileImage immediately.
      const allUsers = [...(favourites || []), ...(directMessages || [])];
      const selected = allUsers.find((u: any) => u?.id + "" === id + "");
      if (selected) dispatch(setChatUserDetails(selected));
      else dispatch(getChatUserDetails(id));
    }
    dispatch(readConversation(id));
    dispatch(getChatUserConversations(id));
    dispatch(changeSelectedChat(id));
  };

  // A new group opens straight away, in a tab where its row can be seen.
  useEffect(() => {
    const created = newGroupRef.current;
    if (!created) return;
    const group = (channels || []).find(
      (c: any) => c.name === created.name && !created.known.has(String(c.id)),
    );
    if (!group) return;
    newGroupRef.current = null;
    setQuery("");
    setTab(current => (current === "groups" ? current : "all"));
    onSelectChat(group.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channels]);

  /*
  reopen the last chat: remember what is open, and open it again on the next visit
  (desktop only; on phones the list comes first)
  */
  const { userProfile } = useProfile();
  const userId = userProfile?.id ?? userProfile?.uid ?? "";
  useEffect(() => {
    if (!userId || selectedChat == null) return;
    const isChannel =
      !!chatUserDetails?.isChannel && String(chatUserDetails?.id) === String(selectedChat);
    try {
      localStorage.setItem(lastChatKey(userId), JSON.stringify({ id: selectedChat, isChannel }));
    } catch {
      // Not saved: the next visit opens the newest chat instead.
    }
  }, [userId, selectedChat, chatUserDetails?.id, chatUserDetails?.isChannel]);

  const restoredRef = useRef(false);
  const [waitedLongEnough, setWaitedLongEnough] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaitedLongEnough(true), RESTORE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (restoredRef.current) return;
    if (selectedChat != null || !window.matchMedia("(min-width: 992px)").matches) {
      restoredRef.current = true;
      return;
    }
    const people: any[] = [...(favourites || []), ...(directMessages || [])];
    const groups: any[] = channels || [];
    if (!people.length && !groups.length) return;

    const saved = userId ? readLastChat(userId) : null;
    if (saved) {
      const found = (saved.isChannel ? groups : people).find(
        (chat: any) => String(chat?.id) === String(saved.id),
      );
      if (found) {
        restoredRef.current = true;
        onSelectChat(found.id, saved.isChannel);
        return;
      }
      // The lists may still be loading; give them a moment before giving up on it.
      if (!waitedLongEnough) return;
    }

    // Nothing saved (or it is gone): open the most recent conversation.
    const time = (chat: any) => new Date(chat?.lastMessage?.time || 0).getTime() || 0;
    const newest = [
      ...people.map(chat => ({ chat, isChannel: false })),
      ...groups.map(chat => ({ chat, isChannel: true })),
    ].sort((a, b) => time(b.chat) - time(a.chat))[0];
    if (newest) {
      restoredRef.current = true;
      onSelectChat(newest.chat.id, newest.isChannel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favourites, directMessages, channels, selectedChat, userId, waitedLongEnough]);

  /*
  archive contacts
  */
  useEffect(() => {
    dispatch(getArchiveContact());
  }, [dispatch]);
  useEffect(() => {
    if (isContactArchiveToggled) {
      dispatch(getArchiveContact());
      dispatch(getFavourites());
      dispatch(getDirectMessages());
      dispatch(getChannels());
      // Group ids and user ids overlap, so an open group must not be looked up as a person.
      if (chatUserDetails.id != null && !chatUserDetails.isChannel) {
        dispatch(getChatUserDetails(chatUserDetails.id));
      }
    }
  }, [dispatch, isContactArchiveToggled, chatUserDetails.id, chatUserDetails.isChannel]);

  /* search: filters the rows by name, role or last message */
  const matches = (chat: any) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const text = [
      chat?.name,
      chat?.firstName,
      chat?.lastName,
      chat?.about,
      chat?.lastMessage?.text,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return text.includes(q);
  };

  const groupFriends = useMemo(() => {
    const merged = [...(directMessages || []), ...(favourites || [])];
    const friendsById = new Map<string, any>();
    merged.forEach((friend: any) => {
      if (!friend?.id) return;
      const key = String(friend.id);
      if (!friendsById.has(key)) {
        friendsById.set(key, friend);
      }
    });
    return Array.from(friendsById.values());
  }, [directMessages, favourites]);

  // Set of favourite user IDs for quick lookup in the DirectMessages list
  const favouriteIds = useMemo<Set<string>>(
    () => new Set<string>((favourites || []).map((u: any) => String(u.id))),
    [favourites]
  );

  // Hide users from Direct Messages once they are in Favourites.
  const directMessagesOnly = useMemo(
    () =>
      (directMessages || []).filter(
        (u: any) => !favouriteIds.has(String(u.id))
      ),
    [directMessages, favouriteIds]
  );

  const onToggleFavourite = (id: number | string) => {
    dispatch(toggleFavouriteContact(id));
  };
  const onToggleArchive = (id: number | string) => {
    dispatch(toggleArchiveContact(id));
  };

  // A chat without messages yet counts from when it was made.
  const lastTime = (chat: any) => new Date(chat?.lastMessage?.time || chat?.createdAt || 0).getTime() || 0;
  const messageRows = useMemo<{ isChannel: boolean; chat: any }[]>(() => {
    const people = directMessagesOnly.map((u: any) => ({ isChannel: false, chat: u }));
    const groups = (channels || []).map((c: any) => ({ isChannel: true, chat: c }));
    const rows = tab === "direct" ? people : tab === "groups" ? groups : [...people, ...groups];
    return rows
      .filter((row: { chat: any }) => matches(row.chat))
      .sort((a: { chat: any }, b: { chat: any }) => lastTime(b.chat) - lastTime(a.chat));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directMessagesOnly, channels, tab, query]);
  const pinned = (tab === "groups" ? [] : favourites || []).filter(matches);
  const archived = (archiveContacts || []).filter(matches);
  // Searching everywhere includes the archive.
  const archivedHits = tab === "all" && query.trim() ? archived : [];
  const archivedList = (chats: any[]) => (
    <ul className="om-chats__list">
      {chats.map((user: any) => (
        <ChatUser
          key={`a-${user.id}`}
          user={user}
          selectedChat={selectedChat}
          onSelectChat={onSelectChat}
          onToggleArchive={onToggleArchive}
          isArchived
        />
      ))}
    </ul>
  );

  const isFirstLoad = useIsFirstChatsLoad();
  const showSkeleton = isFirstLoad && !favourites?.length && !directMessages?.length && !channels?.length;

  return (
    <>
      <div className="om-chats">
        <header className="om-panel-head">
          <h2 className="om-panel-head__title">Chats</h2>
          <ProfileButton />
        </header>
        <div className="om-chats__tools">
          <label className="om-chats__search">
            <Search size={14} aria-hidden />
            <span className="visually-hidden">Search chats</span>
            <input
              type="search"
              id="serachChatUser"
              placeholder="Search chats…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoComplete="off"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <div className="om-chats__bar">
          <div className="om-chats__tabs" role="group" aria-label="Show">
            {CHAT_TABS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
                {label}
                {id === "archived" && archiveContacts?.length > 0 && <span>{archiveContacts.length}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="om-head-btn om-chats__new"
            onClick={openCreateChannelModal}
            aria-label="New group"
            title="New group"
          >
            <Plus size={16} aria-hidden />
          </button>
        </div>
        <AppSimpleBar className="om-chats__scroll">
          {showSkeleton ? (
            <SkeletonRows label="Loading chats" rows={9} />
          ) : tab !== "archived" ? (
            <>
              {pinned.length > 0 && (
                <section className="om-chats__section">
                  <h5 className="om-chats__label">Pinned</h5>
                  <ul className="om-chats__list">
                    {pinned.map((user: any) => (
                      <ChatUser
                        key={`p-${user.id}`}
                        user={user}
                        selectedChat={selectedChat}
                        onSelectChat={onSelectChat}
                        onToggleFavourite={onToggleFavourite}
                        onToggleArchive={onToggleArchive}
                        isFavourite
                      />
                    ))}
                  </ul>
                </section>
              )}

              <section className="om-chats__section">
                {/* Nothing to tell apart when this is the only list. */}
                {pinned.length > 0 && messageRows.length > 0 && <h5 className="om-chats__label">Recent</h5>}
                <ul className="om-chats__list">
                  {messageRows.map(({ isChannel, chat }) =>
                    isChannel ? (
                      <ChatChannel
                        key={`c-${chat.id}`}
                        channel={chat}
                        selectedChat={selectedChat}
                        onSelectChat={onSelectChat}
                      />
                    ) : (
                      <ChatUser
                        key={`u-${chat.id}`}
                        user={chat}
                        selectedChat={selectedChat}
                        onSelectChat={onSelectChat}
                        onToggleFavourite={onToggleFavourite}
                        onToggleArchive={onToggleArchive}
                        isFavourite={favouriteIds.has(String(chat.id))}
                      />
                    )
                  )}
                </ul>
                {query && !messageRows.length && !pinned.length && !archivedHits.length && (
                  <p className="om-empty">No chats match “{query}”.</p>
                )}
                {!query && tab === "groups" && messageRows.length === 0 && (
                  <button type="button" className="om-chats__create" onClick={openCreateChannelModal}>
                    <Plus size={14} /> Create your first group
                  </button>
                )}
              </section>
              {archivedHits.length > 0 && (
                <section className="om-chats__section">
                  <h5 className="om-chats__label">Archived</h5>
                  {archivedList(archivedHits)}
                </section>
              )}
            </>
          ) : (
            <section className="om-chats__section">
              {archivedList(archived)}
              {!archived.length && (
                <p className="om-empty">
                  {query
                    ? `No archived chats match “${query}”.`
                    : "Nothing archived. To put a chat away, choose Archive chat in its ⋯ menu."}
                </p>
              )}
            </section>
          )}
        </AppSimpleBar>
      </div>
      {/* add group Modal */}
      {isOpenCreateChannel && (
        <AddGroupModal
          isOpen={isOpenCreateChannel}
          onClose={closeCreateChannelModal}
          onCreateChannel={onCreateChannel}
          friends={groupFriends}
          isBusy={!!createChannelLoading}
        />
      )}

    </>
  );
};

export default Index;
