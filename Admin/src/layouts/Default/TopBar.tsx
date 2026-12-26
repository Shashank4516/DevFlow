import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import classnames from "classnames";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import { createSelector } from "reselect";

import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/lexend/500.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";

import { useProfile, useRedux } from "../../hooks/index";
import { changeTab } from "../../redux/actions";
import { LAYOUT_MODES, TABS } from "../../constants/index";
import { useNotifications } from "../../contexts/NotificationsContext";
import ConnectGitHubModal from "../../components/ConnectGitHubModal";

// Figma: Omega - HR Chat Dashboard, top bar (228:4257).
import logo from "../../assets/images/omega/logo.svg";
import projectsIcon from "../../assets/images/omega/nav-dashboard.svg";
import peopleIcon from "../../assets/images/omega/nav-users.svg";
import notificationIcon from "../../assets/images/omega/notification.svg";
import messageNotifIcon from "../../assets/images/omega/message-notif.svg";
import arrowDown from "../../assets/images/omega/arrow-down.svg";
import avatarFallback from "../../assets/images/users/user-dummy-img.jpg";

/** Ask the dashboard to open the people search panel (it owns that panel). */
export const OPEN_PEOPLE_SEARCH = "devflow:open-people-search";

/* Icons with no counterpart in the design, drawn in the same 20px, 1.5px-stroke line style. */
const ChatsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M8.5 19H8c-4 0-6-1-6-6V8c0-4 2-6 6-6h8c4 0 6 2 6 6v5c0 4-2 6-6 6h-.5c-.31 0-.61.15-.8.4l-1.5 2c-.66.88-1.74.88-2.4 0l-1.5-2c-.16-.22-.53-.4-.8-.4Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeMiterlimit="10"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M7 8h10M7 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const CallsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M21.97 18.33c0 .36-.08.73-.25 1.09-.17.36-.39.7-.68 1.02-.49.54-1.03.93-1.64 1.18-.6.25-1.25.38-1.95.38-1.02 0-2.11-.24-3.26-.73s-2.3-1.15-3.44-1.98a28.75 28.75 0 0 1-3.28-2.8 28.42 28.42 0 0 1-2.79-3.27c-.82-1.14-1.48-2.28-1.96-3.41C2.24 8.67 2 7.58 2 6.54c0-.68.12-1.33.36-1.93.24-.61.62-1.17 1.15-1.67C4.15 2.31 4.85 2 5.59 2c.28 0 .56.06.81.18.26.12.49.3.67.56l2.32 3.27c.18.25.31.48.4.7.09.21.14.42.14.61 0 .24-.07.48-.21.71-.13.23-.32.47-.56.71l-.76.79c-.11.11-.16.24-.16.4 0 .08.01.15.03.23.03.08.06.14.08.2.18.33.49.76.93 1.28.45.52.93 1.05 1.45 1.58.54.53 1.06 1.02 1.59 1.47.52.44.95.74 1.29.92.05.02.11.05.18.08.08.03.16.04.25.04.17 0 .3-.06.41-.17l.76-.75c.25-.25.49-.44.72-.56.23-.14.46-.21.71-.21.19 0 .39.04.61.13.22.09.45.22.7.39l3.31 2.35c.26.18.44.39.55.64.1.25.16.5.16.78Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeMiterlimit="10"
    />
  </svg>
);

const GithubIcon = () => <i className="bx bxl-github om-nav__bx" aria-hidden />;

type NavEntry = {
  id: string;
  label: string;
  icon: React.ReactNode;
  tab?: string;
  onClick?: () => void;
  desktopOnly?: boolean;
};

const TopBar = ({ onChangeLayoutMode }: { onChangeLayoutMode: (mode: string) => void }) => {
  const { dispatch, useAppSelector } = useRedux();
  const { userProfile } = useProfile();
  const { unreadCount } = useNotifications();

  const state = useAppSelector(
    createSelector(
      (s: any) => s.Layout,
      (s: any) => s.Github,
      (s: any) => s.Chats,
      (s: any) => s.Settings,
      (layout, github, chats, settings) => ({
        activeTab: layout.activeTab,
        layoutMode: layout.layoutMode,
        githubConnected: github.connected,
        directMessages: chats.directMessages,
        favourites: chats.favourites,
        channels: chats.channels,
        title: settings?.settings?.basicDetails?.title,
      }),
    ),
  );
  const { activeTab, layoutMode, githubConnected, title } = state;

  // A conversation with unread messages anywhere puts the dot on the message icon.
  const seen = new Set<string>();
  const unreadChats = [...(state.favourites || []), ...(state.directMessages || []), ...(state.channels || [])].filter(
    (chat: any) => {
      const key = `${chat?.members ? "c" : "u"}-${chat?.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return Number(chat?.meta?.unRead || 0) > 0;
    },
  ).length;

  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const goTo = (tab: string) => {
    if (tab === TABS.GITHUB && !githubConnected) {
      setGithubModalOpen(true);
      return;
    }
    dispatch(changeTab(tab as any));
  };

  const name =
    [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(" ") ||
    userProfile?.displayName ||
    userProfile?.email ||
    "You";
  const role = (typeof title === "string" && title.trim()) || "DevFlow member";
  const resolvedPhoto = typeof userProfile?.profileImage === "string" ? userProfile.profileImage.trim() : "";
  const [photo, setPhoto] = useState(resolvedPhoto || avatarFallback);
  useEffect(() => setPhoto(resolvedPhoto || avatarFallback), [resolvedPhoto]);

  const isDark = layoutMode === LAYOUT_MODES.DARK;

  const nav: NavEntry[] = [
    { id: "chats", label: "Chats", icon: <ChatsIcon />, tab: TABS.CHAT },
    {
      id: "people",
      label: "People",
      icon: <img src={peopleIcon} alt="" width={20} height={20} />,
      onClick: () => window.dispatchEvent(new Event(OPEN_PEOPLE_SEARCH)),
    },
    {
      id: "projects",
      label: "Projects",
      icon: <img src={projectsIcon} alt="" width={20} height={20} />,
      tab: TABS.STACK,
    },
    { id: "calls", label: "Calls", icon: <CallsIcon />, tab: TABS.CALLS },
    { id: "github", label: "GitHub", icon: <GithubIcon />, tab: TABS.GITHUB },
  ];

  return (
    <header className="om-topbar">
      <Link to="/dashboard" className="om-brand" onClick={() => goTo(TABS.CHAT)} aria-label="DevFlow home">
        <img src={logo} alt="" width={36} height={36} />
        <span className="om-brand__name">DevFlow</span>
      </Link>

      <nav className="om-nav" aria-label="Main">
        {nav.map(item => {
          const isActive = !!item.tab && activeTab === item.tab;
          return (
            <button
              key={item.id}
              type="button"
              className={classnames("om-nav__item", { "is-active": isActive })}
              aria-current={isActive ? "page" : undefined}
              onClick={item.onClick || (() => goTo(item.tab!))}
            >
              <span className="om-nav__icon">{item.icon}</span>
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="om-topbar__right">
        <div className="om-topbar__icons">
          <button
            type="button"
            className={classnames("om-round-btn", { "is-active": activeTab === TABS.NOTIFICATIONS })}
            onClick={() => goTo(TABS.NOTIFICATIONS)}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
            title="Notifications"
          >
            <span className="om-round-btn__icon">
              <img src={notificationIcon} alt="" width={15.3667} height={17.8667} />
            </span>
            {unreadCount > 0 && <span className="om-round-btn__dot" />}
          </button>
          <button
            type="button"
            className="om-round-btn"
            onClick={() => goTo(TABS.CHAT)}
            aria-label={unreadChats > 0 ? `Messages, ${unreadChats} unread chats` : "Messages"}
            title="Messages"
          >
            <span className="om-round-btn__icon">
              <img src={messageNotifIcon} alt="" width={20} height={20} />
            </span>
            {unreadChats === 0 && <span className="om-round-btn__mask" aria-hidden />}
          </button>
        </div>

        <Dropdown isOpen={menuOpen} toggle={() => setMenuOpen(open => !open)} className="om-profile">
          <DropdownToggle tag="button" type="button" className="om-profile__toggle" aria-label="Account menu">
            <img
              src={photo}
              alt=""
              className="om-profile__avatar"
              onError={() => setPhoto(avatarFallback)}
              referrerPolicy="no-referrer"
            />
            <span className="om-profile__text">
              <span className="om-profile__name" title={name}>
                {name}
              </span>
              <span className="om-profile__role" title={role}>
                {role}
              </span>
            </span>
            <img src={arrowDown} alt="" width={20} height={20} className="om-profile__chevron" />
          </DropdownToggle>
          <DropdownMenu end className="app-menu account-menu">
            <div className="account-menu__head">
              <img src={photo} alt="" className="account-menu__avatar" referrerPolicy="no-referrer" />
              <div className="account-menu__who">
                <span className="account-menu__name" title={name}>
                  {name}
                </span>
                {userProfile?.email && userProfile.email !== name && (
                  <span className="account-menu__email" title={userProfile.email}>
                    {userProfile.email}
                  </span>
                )}
              </div>
            </div>
            <DropdownItem divider />
            <DropdownItem className="app-menu__item" onClick={() => goTo(TABS.USERS)}>
              <i className="bx bx-user-circle"></i>
              Profile &amp; settings
            </DropdownItem>
            <DropdownItem
              className="app-menu__item"
              onClick={() => onChangeLayoutMode(isDark ? LAYOUT_MODES.LIGHT : LAYOUT_MODES.DARK)}
            >
              <i className={isDark ? "bx bx-sun" : "bx bx-moon"}></i>
              {isDark ? "Light mode" : "Dark mode"}
            </DropdownItem>
            <DropdownItem className="app-menu__item" tag={Link} to="/auth-changepassword">
              <i className="bx bx-lock-alt"></i>
              Change password
            </DropdownItem>
            <DropdownItem divider />
            <DropdownItem className="app-menu__item app-menu__item--danger" tag="a" href="/logout">
              <i className="bx bx-log-out"></i>
              Log out
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>

      <ConnectGitHubModal isOpen={githubModalOpen} toggle={() => setGithubModalOpen(false)} />
    </header>
  );
};

export default TopBar;
