import React, { useEffect, useMemo, useState } from "react";
import { createSelector } from "reselect";
// hooks
import { useRedux } from "../../../hooks/index";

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
import pinnedIcon from "../../../assets/images/wordsnap/pinned.svg";
import messagesIcon from "../../../assets/images/wordsnap/messages.svg";

type ChatFilter = "all" | "personal" | "groups";
const CHAT_FILTERS: { id: ChatFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "personal", label: "Personal" },
  { id: "groups", label: "Groups" },
];
import Archive from "./Archive";
import { CHATS_TABS } from "../../../constants";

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
        selectedChat: props.selectedChat,
        isFavouriteContactToggled: props.isFavouriteContactToggled,
        archiveContacts: props.archiveContacts,
        isContactArchiveToggled: props.isContactArchiveToggled,
        chatUserDetails:props.chatUserDetails,
    })
  );

  // Inside your component
  const {favourites, directMessages, channels, isChannelCreated, selectedChat, isFavouriteContactToggled,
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

  //serach recent user
  const searchUsers = () => {
    var li, a, i, txtValue: any;
    const inputValue: any = document.getElementById("serachChatUser");
    const filter: any = inputValue.value.toUpperCase();
    const ul: any = document.querySelector(".chat-room-list");
      li = ul.getElementsByTagName("li");
      for (i = 0; i < li.length; i++) {
        a = li[i].getElementsByTagName("a")[0];
        txtValue = a.textContent || a.innerText;
        if (txtValue.toUpperCase().indexOf(filter) > -1) {
          li[i].style.display = "";
        } else {
          li[i].style.display = "none";
        }
      }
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
    return rows.sort((a: { chat: any }, b: { chat: any }) => lastTime(b.chat) - lastTime(a.chat));
  }, [directMessagesOnly, channels, filter]);
  const pinned = filter === "groups" ? [] : favourites || [];

  return (
    <>
      <div className="ws-chats">
        <div className="ws-tabs" role="tablist" aria-label="Show chats">
          {CHAT_FILTERS.map(f => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={classnames("ws-tabs__tab", { "is-active": filter === f.id })}
              onClick={() => {
                setFilter(f.id);
                onChangeTab(CHATS_TABS.DEFAULT);
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        <AppSimpleBar className="chat-room-list ws-chat-scroll">
          {active === CHATS_TABS.DEFAULT && (
            <>
              {pinned.length > 0 && (
                <section className="ws-section">
                  <h5 className="ws-section__title">
                    Pinned Message
                    <img src={pinnedIcon} alt="" width={16} height={16} />
                  </h5>
                  <ul className="list-unstyled chat-list chat-user-list">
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

              <section className="ws-section">
                <h5 className="ws-section__title">
                  Messages
                  {filter === "groups" ? (
                    <button
                      type="button"
                      className="ws-section__add"
                      onClick={openCreateChannelModal}
                      aria-label="Create group"
                      title="Create group"
                    >
                      <i className="bx bx-plus" />
                    </button>
                  ) : (
                    <img src={messagesIcon} alt="" width={16} height={16} />
                  )}
                </h5>
                <ul className="list-unstyled chat-list chat-user-list">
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
                {filter === "groups" && messageRows.length === 0 && (
                  <button type="button" className="ws-empty-action" onClick={openCreateChannelModal}>
                    <i className="bx bx-plus" /> Create your first group
                  </button>
                )}
              </section>

              <button
                type="button"
                className="chat-archive-link"
                onClick={() => onChangeTab(CHATS_TABS.ARCHIVE)}
              >
                <i className="bx bx-archive" />
                <span>Archived</span>
                {(archiveContacts || []).length > 0 && (
                  <span className="chat-archive-link__count">{archiveContacts.length}</span>
                )}
                <i className="bx bx-chevron-right" />
              </button>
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
                className="chat-archive-link"
                onClick={() => onChangeTab(CHATS_TABS.DEFAULT)}
              >
                <i className="bx bx-chevron-left" />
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
        />
      )}

    </>
  );
};

export default Index;
