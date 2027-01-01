import React, { useEffect, useMemo, useRef, useState } from "react";
import { createSelector } from "reselect";
// hooks
import { useProfile, useRedux } from "../../../hooks/index";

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
} from "../../../redux/actions";

// interfaces
import { CreateChannelPostData } from "../../../redux/actions";

// components
import AppSimpleBar from "../../../components/AppSimpleBar";
import AddGroupModal from "../../../components/AddGroupModal";

import ChatUser from "./ChatUser";
import ChatChannel from "./ChatChannel";
import classnames from "classnames";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import {
  Archive as ArchiveIcon,
  Check,
  ChevronLeft,
  Ellipsis,
  ListFilter,
  MessageSquare,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";

type ChatFilter = "all" | "personal" | "groups";
const CHAT_FILTERS: { id: ChatFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "personal", label: "Personal" },
  { id: "groups", label: "Groups" },
];
import Archive from "./Archive";
import { CHATS_TABS } from "../../../constants";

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

  /*
  channel creation handeling
  */
  const [isOpenCreateChannel, setIsOpenCreateChannel] =
    useState<boolean>(false);
  const openCreateChannelModal = () => {
    setIsOpenCreateChannel(true);
  };
  const closeCreateChannelModal = () => {
    setIsOpenCreateChannel(false);
  };
  const onCreateChannel = (channelData: CreateChannelPostData) => {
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
  tab handeling
  */
  const [active, setActive] = useState(CHATS_TABS.DEFAULT);
  const onChangeTab = (tab: CHATS_TABS) => {
    setActive(tab);
  };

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
      dispatch(getChatUserDetails(chatUserDetails.id));
    }
  }, [dispatch, isContactArchiveToggled, chatUserDetails.id]);

  /* search: filters the rows by name, role or last message */
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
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

  /* All / Personal / Groups, as in the design. */
  const [filter, setFilter] = useState<ChatFilter>("all");
  const lastTime = (chat: any) => new Date(chat?.lastMessage?.time || 0).getTime() || 0;
  const messageRows = useMemo<{ isChannel: boolean; chat: any }[]>(() => {
    const people = directMessagesOnly.map((u: any) => ({ isChannel: false, chat: u }));
    const groups = (channels || []).map((c: any) => ({ isChannel: true, chat: c }));
    const rows = filter === "personal" ? people : filter === "groups" ? groups : [...people, ...groups];
    return rows
      .filter((row: { chat: any }) => matches(row.chat))
      .sort((a: { chat: any }, b: { chat: any }) => lastTime(b.chat) - lastTime(a.chat));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [directMessagesOnly, channels, filter, query]);
  const pinned = (filter === "groups" ? [] : favourites || []).filter(matches);

  return (
    <>
      <div className="om-chats">
        <header className="om-panel-head">
          <h2 className="om-panel-head__title">Chats</h2>
          <Dropdown isOpen={menuOpen} toggle={() => setMenuOpen(open => !open)}>
            <DropdownToggle tag="button" type="button" className="om-head-btn" aria-label="Chat list options">
              <Ellipsis size={16} />
            </DropdownToggle>
            <DropdownMenu end className="app-menu">
              <DropdownItem className="app-menu__item" onClick={openCreateChannelModal}>
                <Users size={15} />
                New group
              </DropdownItem>
              <DropdownItem
                className="app-menu__item"
                onClick={() => onChangeTab(active === CHATS_TABS.ARCHIVE ? CHATS_TABS.DEFAULT : CHATS_TABS.ARCHIVE)}
              >
                {active === CHATS_TABS.ARCHIVE ? <MessageSquare size={15} /> : <ArchiveIcon size={15} />}
                {active === CHATS_TABS.ARCHIVE ? "Back to chats" : "Archived chats"}
                {active !== CHATS_TABS.ARCHIVE && (archiveContacts || []).length > 0 && (
                  <span className="app-menu__count">{archiveContacts.length}</span>
                )}
              </DropdownItem>
            </DropdownMenu>
          </Dropdown>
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
          <Dropdown isOpen={filterOpen} toggle={() => setFilterOpen(open => !open)}>
            <DropdownToggle
              tag="button"
              type="button"
              className={classnames("om-head-btn", { "is-active": filter !== "all" })}
              aria-label={`Show: ${CHAT_FILTERS.find(f => f.id === filter)?.label}`}
              title="Filter chats"
            >
              <ListFilter size={16} />
            </DropdownToggle>
            <DropdownMenu end className="app-menu">
              {CHAT_FILTERS.map(f => (
                <DropdownItem
                  key={f.id}
                  className="app-menu__item"
                  active={filter === f.id}
                  onClick={() => {
                    setFilter(f.id);
                    onChangeTab(CHATS_TABS.DEFAULT);
                  }}
                >
                  <Check size={15} style={{ opacity: filter === f.id ? 1 : 0 }} />
                  {f.label === "All" ? "All chats" : f.label}
                </DropdownItem>
              ))}
            </DropdownMenu>
          </Dropdown>
        </div>
        <AppSimpleBar className="om-chats__scroll">
          {active === CHATS_TABS.DEFAULT && (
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
                        isFavourite
                      />
                    ))}
                  </ul>
                </section>
              )}

              <section className="om-chats__section">
                <h5 className="om-chats__label">
                  {filter === "groups" ? "Groups" : filter === "personal" ? "Direct messages" : "Recent"}
                  {filter === "groups" && (
                    <button
                      type="button"
                      className="om-head-btn"
                      onClick={openCreateChannelModal}
                      aria-label="Create group"
                      title="Create group"
                    >
                      <Plus size={14} />
                    </button>
                  )}
                </h5>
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
                        isFavourite={favouriteIds.has(String(chat.id))}
                      />
                    )
                  )}
                </ul>
                {query && messageRows.length === 0 && pinned.length === 0 && (
                  <p className="om-empty">No chats match “{query}”.</p>
                )}
                {!query && filter === "groups" && messageRows.length === 0 && (
                  <button type="button" className="om-chats__create" onClick={openCreateChannelModal}>
                    <Plus size={14} /> Create your first group
                  </button>
                )}
              </section>
            </>
          )}
          {active === CHATS_TABS.ARCHIVE && (
            <>
              <Archive
                archiveContacts={archiveContacts}
                selectedChat={selectedChat}
                onSelectChat={onSelectChat}
              />
              <button
                type="button"
                className="om-chats__create"
                onClick={() => onChangeTab(CHATS_TABS.DEFAULT)}
              >
                <ChevronLeft size={14} />
                <span>Back to chats</span>
              </button>
            </>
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
