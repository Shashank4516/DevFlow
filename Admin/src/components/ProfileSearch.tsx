import React from "react";

import { useProfile, useRedux } from "../hooks/index";
import { changeTab } from "../redux/actions";
import { TABS } from "../constants/index";

import searchIcon from "../assets/images/wordsnap/search.svg";
import onlineDot from "../assets/images/wordsnap/online.svg";
import avatarFallback from "../assets/images/users/user-dummy-img.jpg";

interface ProfileSearchProps {
  onOpen: () => void;
}

/**
 * Top of the list card: who is signed in, and a search button.
 * Figma: WordSnap - Message Dashboard, node 22:1058. Searching happens in FriendSearchPanel.
 */
const ProfileSearch = ({ onOpen }: ProfileSearchProps) => {
  const { userProfile } = useProfile();
  const { dispatch } = useRedux();
  const name =
    [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(" ") ||
    userProfile?.displayName ||
    userProfile?.email ||
    "You";
  const photo =
    typeof userProfile?.profileImage === "string" && userProfile.profileImage.trim()
      ? userProfile.profileImage
      : avatarFallback;

  return (
    <div className="ws-account">
      <button type="button" className="ws-account__me" onClick={() => dispatch(changeTab(TABS.USERS))}>
        <span className="ws-account__avatar">
          <img src={photo} alt="" referrerPolicy="no-referrer" />
          <img src={onlineDot} alt="" className="ws-account__online" />
        </span>
        <span className="ws-account__text">
          <span className="ws-account__name">{name}</span>
          <span className="ws-account__sub">Info account</span>
        </span>
      </button>
      <button type="button" className="ws-account__search" onClick={onOpen} aria-label="Search people">
        <img src={searchIcon} alt="" width={24} height={24} />
      </button>
    </div>
  );
};

export default ProfileSearch;
