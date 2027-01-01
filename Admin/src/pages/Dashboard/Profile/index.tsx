import React, { useEffect, useMemo, useState } from "react";
import { createSelector } from "reselect";
import { Link } from "react-router-dom";
import { Copy, LogOut } from "lucide-react";

import { useRedux } from "../../../hooks/index";
import Loader from "../../../components/Loader";
import { STATUS_TYPES } from "../../../constants";
import { SettingsTypes } from "../../../data/settings";
import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { getSoundSettings, playSendSound, saveSoundSettings } from "../../../helpers/chatSounds";
import { updateSettings as updateSettingsApi } from "../../../api/index";
import ProfileHero from "./ProfileHero";
import ProfileForm, { ProfileFields } from "./ProfileForm";
import SharedFiles from "./SharedFiles";
import { PhotoKind } from "./photo";

import { getProfileDetails, getSettings, setSettingsFromAuthUser } from "../../../redux/actions";
import { settingsApiResponseSuccess } from "../../../redux/settings/actions";
import { SettingsActionTypes } from "../../../redux/settings/types";
import { getLoggedinUser } from "../../../api/apiCore";

const PROFILE_STORAGE_KEY = "devflow_profile_basicDetails";
function getBasicDetailsWithSaved(reduxBasicDetails: any) {
  try {
    const authUser = getLoggedinUser();
    const saved = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        const merged = { ...(reduxBasicDetails || {}), ...parsed };
        if (merged.profile && !merged.avatar) merged.avatar = merged.profile;
        if (authUser?.photoURL) {
          const gmailAvatar = authUser.profileImage || authUser.photoURL;
          const isDefault = !merged.profile || /avatar-?1|avatar1\.(jpg|jpeg|png)/i.test(String(merged.profile));
          if (isDefault) {
            merged.profile = gmailAvatar;
            merged.avatar = gmailAvatar;
          }
        }
        return merged;
      }
    }
  } catch (_) {}
  return reduxBasicDetails || {};
}

const copy = async (text: string, label: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showSuccessNotification(`${label} copied`);
  } catch {
    showErrorNotification("Your browser blocked copying. Select the text and copy it by hand.");
  }
};

/** My profile: one page with what others see, the account, and the few preferences there are. */
const Index = () => {
  const { dispatch, useAppSelector } = useRedux();

  const errorData = createSelector(
    (state: any) => state.Profile,
    (state: any) => state.Settings,
    (state: any) => state.Chats,
    (profile, settings, chats) => ({
      settingsData: settings?.settings as SettingsTypes | undefined,
      getSettingsLoading: settings?.getSettingsLoading as boolean,
      status: settings?.settings?.status as string | undefined,
      directMessages: chats.directMessages,
      favourites: chats.favourites,
      archiveContacts: chats.archiveContacts,
      channels: chats.channels,
      profileDetails: profile.profileDetails,
      getProfileLoading: profile.getProfileLoading,
      isProfileFetched: profile.isProfileFetched,
      /** From /auth/me.php — mock GET_PROFILE_DETAILS does not include this */
      profileTagFromSession: settings?.settings?.basicDetails?.profileTag as string | undefined,
    })
  );
  const {
    settingsData,
    getSettingsLoading,
    status,
    directMessages,
    favourites,
    archiveContacts,
    channels,
    profileDetails,
    getProfileLoading,
    isProfileFetched,
    profileTagFromSession,
  } = useAppSelector(errorData);

  // Settings hold what the user edits (name, photos, location), so they win over the
  // profile endpoint, which adds the description, media and files.
  const basicDetails = useMemo(() => {
    const merged = {
      ...getBasicDetailsWithSaved(profileDetails?.basicDetails),
      ...(settingsData?.basicDetails || {}),
    };
    if (merged.profile) merged.avatar = merged.profile;
    if (profileTagFromSession) merged.profileTag = profileTagFromSession;
    return merged;
  }, [profileDetails?.basicDetails, settingsData?.basicDetails, profileTagFromSession]);

  useEffect(() => {
    dispatch(getProfileDetails());
    dispatch(getSettings());
  }, [dispatch]);

  /** Stores one setting, then puts it in the store. Tells the user when it did not work. */
  const save = async (field: string, value: any) => {
    try {
      const response = await updateSettingsApi(field, value);
      dispatch(settingsApiResponseSuccess(SettingsActionTypes.UPDATE_USER_SETTINGS, response, { field, value }));
      return true;
    } catch {
      showErrorNotification("Couldn't save. Check your connection and try again.");
      return false;
    }
  };
  const onSaveDetails = async (fields: ProfileFields) => {
    const fullName = `${fields.firstName} ${fields.lastName}`.trim();
    const saved = await save("basicDetails", { ...fields, fullName });
    if (saved) showSuccessNotification("Profile saved");
    return saved;
  };
  const onPhotoSaved = (kind: PhotoKind, url: string) => {
    // The upload already stored it; this shows it everywhere.
    const change: any = kind === "avatar" ? { profile: url, avatar: url } : { coverImage: url };
    dispatch(setSettingsFromAuthUser(change));
  };

  const [sounds, setSounds] = useState(() => getSoundSettings().messages);
  const onToggleSounds = (on: boolean) => {
    setSounds(on);
    saveSoundSettings({ messages: on });
    if (on) playSendSound(); // So that people hear what they turned on.
  };

  const friendIds = new Set(
    [...(directMessages || []), ...(favourites || []), ...(archiveContacts || [])].map(
      (friend: any) => String(friend.id),
    ),
  );

  const fields: ProfileFields = {
    firstName: basicDetails.firstName || "",
    lastName: basicDetails.lastName || "",
    title: basicDetails.title || "",
    location: basicDetails.location || "",
    description: basicDetails.description || "",
  };
  const name =
    `${fields.firstName} ${fields.lastName}`.trim() || basicDetails.fullName || basicDetails.email || "Your name";
  const isLoading =
    (getProfileLoading && !isProfileFetched) || (getSettingsLoading && !settingsData?.basicDetails);

  return (
    <div className="om-profile">
      <header className="om-panel-head">
        <h2 className="om-panel-head__title">Profile</h2>
      </header>
      {isLoading && <Loader />}
      <div className="om-profile__scroll">
        <div className="om-profile__page">
          <ProfileHero
            name={name}
            summary={[fields.title, fields.location].filter(Boolean).join(" · ")}
            photo={basicDetails.profile || basicDetails.avatar}
            cover={basicDetails.coverImage}
            status={status}
            friendCount={friendIds.size}
            groupCount={(channels || []).length}
            onChangeStatus={(value: STATUS_TYPES) => save("status", value)}
            onPhotoSaved={onPhotoSaved}
          />

          <section className="om-set">
            <h3>About you</h3>
            <ProfileForm saved={fields} onSave={onSaveDetails} />
          </section>

          <section className="om-set">
            <h3>Account</h3>
            <div className="om-set-card">
              <div className="om-set-row">
                <div>
                  <b>Email</b>
                  <p>{basicDetails.email || "Not set"}</p>
                </div>
                {basicDetails.email && (
                  <button type="button" className="om-set-btn" onClick={() => copy(basicDetails.email, "Email")}>
                    <Copy size={14} aria-hidden /> Copy
                  </button>
                )}
              </div>
              {basicDetails.profileTag && (
                <div className="om-set-row">
                  <div>
                    <b>DevFlow tag</b>
                    <p>{basicDetails.profileTag} · Share it so people can find you</p>
                  </div>
                  <button type="button" className="om-set-btn" onClick={() => copy(basicDetails.profileTag, "Tag")}>
                    <Copy size={14} aria-hidden /> Copy
                  </button>
                </div>
              )}
              <div className="om-set-row">
                <div>
                  <b>Password</b>
                  <p>Use at least 8 characters</p>
                </div>
                <Link to="/auth-changepassword" className="om-set-btn">
                  Change
                </Link>
              </div>
            </div>
          </section>

          <section className="om-set">
            <h3>Preferences</h3>
            <div className="om-set-card">
              <label className="om-set-row">
                <span>
                  <b>Message sounds</b>
                  <span className="om-set-row__hint">When you send or receive a message, on this device</span>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  className="om-switch"
                  checked={sounds}
                  onChange={event => onToggleSounds(event.target.checked)}
                />
              </label>
            </div>
          </section>

          <section className="om-set">
            <h3>Shared in chats</h3>
            <SharedFiles media={profileDetails?.media} files={profileDetails?.attachedFiles} />
          </section>

          <a href="/logout" className="om-set-btn om-profile__logout">
            <LogOut size={14} aria-hidden /> Log out
          </a>
        </div>
      </div>
    </div>
  );
};

export default Index;
