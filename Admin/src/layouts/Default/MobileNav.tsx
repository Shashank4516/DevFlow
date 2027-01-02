import React, { useEffect, useState } from "react";
import classnames from "classnames";

import { useProfile, useRedux } from "../../hooks/index";
import { changeTab } from "../../redux/actions";
import { TABS } from "../../constants/index";
import { useNotifications } from "../../contexts/NotificationsContext";
import avatarFallback from "../../assets/images/users/user-dummy-img.jpg";
import Glide from "./Glide";
import { CallsIcon, ChatsIcon, iconPlayer, PeopleIcon } from "./NavIcons";
import NotificationBell from "./NotificationBell";
import { CLOSE_PEOPLE_SEARCH, OPEN_PEOPLE_SEARCH, PEOPLE_SEARCH_CHANGED } from "./peopleSearch";

const PEOPLE = "people";

/** Chats with something unread. A chat can be in more than one of the lists. */
const countUnreadChats = ({ Chats }: any) => {
  const lists = [Chats.favourites, Chats.directMessages, Chats.channels];
  const unread = lists.flatMap(list => list || []).filter((chat: any) => Number(chat.meta?.unRead) > 0);
  return new Set(unread.map((chat: any) => String(chat.id))).size;
};

/** The phone's tab bar. Projects and GitHub need a bigger screen, so they are only in the desktop rail. */
const MobileNav = () => {
  const { dispatch, useAppSelector } = useRedux();
  const { userProfile } = useProfile();
  const { unreadCount } = useNotifications();
  const activeTab = useAppSelector((state: any) => state.Layout.activeTab);
  const unreadChats = useAppSelector(countUnreadChats);

  // People is a panel over the current tab, not a tab in the store.
  const [isPeopleOpen, setIsPeopleOpen] = useState(false);
  useEffect(() => {
    const onChange = (event: Event) => setIsPeopleOpen((event as CustomEvent<boolean>).detail);
    window.addEventListener(PEOPLE_SEARCH_CHANGED, onChange);
    return () => window.removeEventListener(PEOPLE_SEARCH_CHANGED, onChange);
  }, []);

  const image = typeof userProfile?.profileImage === "string" ? userProfile.profileImage.trim() : "";
  const [photo, setPhoto] = useState(image || avatarFallback);
  useEffect(() => setPhoto(image || avatarFallback), [image]);

  const current = isPeopleOpen ? PEOPLE : activeTab;
  const tabs = [
    {
      id: TABS.CHAT,
      label: "Chats",
      unread: unreadChats,
      icon: (
        <>
          <ChatsIcon />
          {unreadChats > 0 && <span className="om-tabbar__dot" />}
        </>
      ),
    },
    { id: PEOPLE, label: "People", icon: <PeopleIcon /> },
    { id: TABS.CALLS, label: "Calls", icon: <CallsIcon /> },
    {
      id: TABS.NOTIFICATIONS,
      label: "Notifications",
      unread: unreadCount,
      icon: <NotificationBell count={unreadCount} isActive={current === TABS.NOTIFICATIONS} />,
    },
    {
      id: TABS.USERS,
      label: "Profile",
      icon: (
        <img
          src={photo}
          alt=""
          className="om-tabbar__photo"
          onError={() => setPhoto(avatarFallback)}
          referrerPolicy="no-referrer"
        />
      ),
    },
  ];

  const goTo = (id: string) => {
    if (id === PEOPLE) {
      window.dispatchEvent(new Event(OPEN_PEOPLE_SEARCH));
      return;
    }
    window.dispatchEvent(new Event(CLOSE_PEOPLE_SEARCH));
    dispatch(changeTab(id as any));
  };

  return (
    <nav className="om-tabbar" aria-label="Main">
      <Glide current={current} />
      {tabs.map(({ id, label, icon, unread }) => (
        <button
          key={id}
          type="button"
          className={classnames("om-tabbar__item", { "is-active": current === id })}
          aria-current={current === id ? "page" : undefined}
          aria-label={unread ? `${label}, ${unread} unread` : label}
          onClick={() => goTo(id)}
          {...iconPlayer}
        >
          <span className="om-tabbar__icon" data-glide>{icon}</span>
          {label}
        </button>
      ))}
    </nav>
  );
};

export default MobileNav;
