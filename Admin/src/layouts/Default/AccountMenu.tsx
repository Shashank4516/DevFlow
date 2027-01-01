import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DropdownItem, DropdownMenu } from "reactstrap";
import { CircleUserRound, KeyRound, LogOut } from "lucide-react";

import { useProfile, useRedux } from "../../hooks/index";
import TwinkleGrid from "../../components/TwinkleGrid";
import avatarFallback from "../../assets/images/users/user-dummy-img.jpg";

interface AccountMenuProps {
  isOpen: boolean;
  onOpenProfile: () => void;
}

/** What opens from my photo, in the desktop rail and in the phone's tab bar. */
const AccountMenu = ({ isOpen, onOpenProfile }: AccountMenuProps) => {
  const { userProfile } = useProfile();
  const { useAppSelector } = useRedux();
  // Settings hold the name as last edited; the session holds the one from sign-in.
  const details = useAppSelector((state: any) => state.Settings?.settings?.basicDetails);

  const fullName = (who: any) => [who?.firstName, who?.lastName].filter(Boolean).join(" ");
  const email: string = userProfile?.email || "";
  const name = fullName(details) || fullName(userProfile) || userProfile?.displayName || email || "You";

  const image = typeof userProfile?.profileImage === "string" ? userProfile.profileImage.trim() : "";
  const [photo, setPhoto] = useState(image || avatarFallback);
  useEffect(() => setPhoto(image || avatarFallback), [image]);

  return (
    <DropdownMenu className="app-menu account-menu">
      <div className="account-menu__head">
        {/* Drawn only while open, so nothing animates behind a closed menu. */}
        {isOpen && (
          <TwinkleGrid
            className="account-menu__dots"
            color="#3d3d3d"
            highlight="#b4b4b4"
            denseEdge="right"
            cell={8}
            reach={0.85}
          />
        )}
        <img
          src={photo}
          alt=""
          className="account-menu__avatar"
          onError={() => setPhoto(avatarFallback)}
          referrerPolicy="no-referrer"
        />
        <span className="account-menu__name" title={name}>
          {name}
        </span>
        {email && email !== name && (
          <span className="account-menu__email" title={email}>
            {email}
          </span>
        )}
      </div>
      <div className="account-menu__items">
        <DropdownItem className="app-menu__item" onClick={onOpenProfile}>
          <CircleUserRound size={16} aria-hidden />
          Profile
        </DropdownItem>
        <DropdownItem className="app-menu__item" tag={Link} to="/auth-changepassword">
          <KeyRound size={16} aria-hidden />
          Change password
        </DropdownItem>
      </div>
      <div className="account-menu__items">
        <DropdownItem className="app-menu__item account-menu__logout" tag="a" href="/logout">
          <LogOut size={16} aria-hidden />
          Log out
        </DropdownItem>
      </div>
    </DropdownMenu>
  );
};

export default AccountMenu;
