import React, { useEffect, useState } from "react";

import { TABS } from "../constants";
import { useProfile, useRedux } from "../hooks";
import { changeTab } from "../redux/actions";
import avatarFallback from "../assets/images/users/user-dummy-img.jpg";

/** My photo at the top of each page on phones: opens my profile. On desktop it is in the rail. */
const ProfileButton = () => {
  const { dispatch } = useRedux();
  const { userProfile } = useProfile();

  const image = typeof userProfile?.profileImage === "string" ? userProfile.profileImage.trim() : "";
  const [photo, setPhoto] = useState(image || avatarFallback);
  useEffect(() => setPhoto(image || avatarFallback), [image]);

  return (
    <button
      type="button"
      className="om-profile-btn"
      aria-label="Profile"
      onClick={() => dispatch(changeTab(TABS.USERS as any))}
    >
      <img src={photo} alt="" onError={() => setPhoto(avatarFallback)} referrerPolicy="no-referrer" />
    </button>
  );
};

export default ProfileButton;
