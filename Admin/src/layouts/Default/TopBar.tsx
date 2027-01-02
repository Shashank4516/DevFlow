import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import classnames from "classnames";
import { Dropdown, DropdownToggle } from "reactstrap";
import { createSelector } from "reselect";

import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/lexend/500.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";

import { useProfile, useRedux } from "../../hooks/index";
import { changeTab } from "../../redux/actions";
import { TABS } from "../../constants/index";
import { useNotifications } from "../../contexts/NotificationsContext";
import AccountMenu from "./AccountMenu";
import Glide from "./Glide";
import NotificationBell from "./NotificationBell";
import { CallsIcon, ChatsIcon, GithubIcon, iconPlayer, PeopleIcon, ProjectsIcon } from "./NavIcons";
import { OPEN_PEOPLE_SEARCH } from "./peopleSearch";
import ConnectGitHubModal from "../../components/ConnectGitHubModal";

// Desktop navigation rail. Phones have MobileNav.
import Logo from "../../components/Logo";
import avatarFallback from "../../assets/images/users/user-dummy-img.jpg";

type NavEntry = {
  id: string;
  label: string;
  icon: React.ReactNode;
  tab?: string;
  onClick?: () => void;
  desktopOnly?: boolean;
};

const TopBar = () => {
  const { dispatch, useAppSelector } = useRedux();
  const { userProfile } = useProfile();
  const { unreadCount } = useNotifications();

  const state = useAppSelector(
    createSelector(
      (s: any) => s.Layout,
      (s: any) => s.Github,
      (layout, github) => ({
        activeTab: layout.activeTab,
        githubConnected: github.connected,
      }),
    ),
  );
  const { activeTab, githubConnected } = state;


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
  const resolvedPhoto = typeof userProfile?.profileImage === "string" ? userProfile.profileImage.trim() : "";
  const [photo, setPhoto] = useState(resolvedPhoto || avatarFallback);
  useEffect(() => setPhoto(resolvedPhoto || avatarFallback), [resolvedPhoto]);

  const nav: NavEntry[] = [
    { id: "chats", label: "Chats", icon: <ChatsIcon />, tab: TABS.CHAT },
    {
      id: "people",
      label: "People",
      icon: <PeopleIcon />,
      onClick: () => window.dispatchEvent(new Event(OPEN_PEOPLE_SEARCH)),
    },
    {
      id: "projects",
      label: "Projects",
      icon: <ProjectsIcon />,
      tab: TABS.STACK,
    },
    { id: "calls", label: "Calls", icon: <CallsIcon />, tab: TABS.CALLS },
    { id: "github", label: "GitHub", icon: <GithubIcon />, tab: TABS.GITHUB },
  ];

  return (
    <header className="om-rail">
      <Glide current={activeTab} />
      <Link
        to="/dashboard"
        className="om-brand"
        onClick={() => goTo(TABS.CHAT)}
        aria-label="DevFlow home"
        title="DevFlow"
      >
        <Logo size={27} className="om-brand__logo" />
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
              title={item.label}
              onClick={item.onClick || (() => goTo(item.tab!))}
              {...iconPlayer}
            >
              <span className="om-nav__icon" data-glide>{item.icon}</span>
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="om-rail__foot">
        <button
          type="button"
          className={classnames("om-round-btn", { "is-active": activeTab === TABS.NOTIFICATIONS })}
          data-glide
          onClick={() => goTo(TABS.NOTIFICATIONS)}
          {...iconPlayer}
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
          title="Notifications"
        >
          <NotificationBell count={unreadCount} isActive={activeTab === TABS.NOTIFICATIONS} />
        </button>

        <Dropdown
          isOpen={menuOpen}
          toggle={() => setMenuOpen(open => !open)}
          direction="end"
          className="om-profile"
        >
          <DropdownToggle
            tag="button"
            type="button"
            className="om-profile__toggle"
            aria-label={`Account menu, ${name}`}
            title={name}
          >
            <img
              src={photo}
              alt=""
              className="om-profile__avatar"
              onError={() => setPhoto(avatarFallback)}
              referrerPolicy="no-referrer"
            />
          </DropdownToggle>
          <AccountMenu isOpen={menuOpen} onOpenProfile={() => goTo(TABS.USERS)} />
        </Dropdown>
      </div>

      <ConnectGitHubModal isOpen={githubModalOpen} toggle={() => setGithubModalOpen(false)} />
    </header>
  );
};

export default TopBar;
