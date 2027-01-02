import React, { useEffect, useMemo, useState } from "react";
import classnames from "classnames";
import { createSelector } from "reselect";
import { Link } from "react-router-dom";
import { Camera, Check, Copy, Download, FileText, LoaderCircle, LogOut, MapPin, PenLine } from "lucide-react";

import { useRedux } from "../../../hooks/index";
import GroupBot, { type BotMood } from "../../../components/GroupBot";
import LightBox from "../../../components/LightBox";
import { SkeletonProfile } from "../../../components/Skeleton";
import TwinkleGrid from "../../../components/TwinkleGrid";
import { STATUS_TYPES, TABS } from "../../../constants";
import { SettingsTypes } from "../../../data/settings";
import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { getSoundSettings, playSendSound, saveSoundSettings } from "../../../helpers/chatSounds";
import { updateSettings as updateSettingsApi } from "../../../api/index";
import EditProfile, { ProfileFields } from "./EditProfile";
import { savePhoto } from "./photo";

import { changeTab, getProfileDetails, getSettings, setSettingsFromAuthUser } from "../../../redux/actions";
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

const STATUSES: { value: string; mood: BotMood }[] = [
  { value: STATUS_TYPES.ACTIVE, mood: "active" },
  { value: STATUS_TYPES.AWAY, mood: "away" },
  { value: STATUS_TYPES.DO_NOT_DISTURB, mood: "busy" },
];
const PHOTOS_SHOWN = 4;
const FACES_SHOWN = 4;

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "?";

const Photo = ({ src, name }: { src?: string; name: string }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return src && !failed ? (
    <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
  ) : (
    <span className="om-bento__initials">{initialsOf(name)}</span>
  );
};

/** The time on this device, kept current. */
const LocalTime = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  return <>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</>;
};

/** A value with a copy button, which turns into a tick once copied. */
const CopyRow = ({ label, value }: { label: string; value?: string }) => {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  if (!value) return null;
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      showErrorNotification("Your browser blocked copying. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="om-bento__row">
      <span>
        <b>{label}</b>
        <small>{value}</small>
      </span>
      <button type="button" className="om-set-btn" aria-label={`Copy ${label}`} onClick={onCopy}>
        {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
        <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
      </button>
    </div>
  );
};

/** My profile: a board of tiles, each showing one thing and doing one thing. */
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

  const [isUploading, setIsUploading] = useState(false);
  const onPickPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be picked again after an error
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await savePhoto(file);
      // The upload already stored it; this shows it everywhere.
      dispatch(setSettingsFromAuthUser({ profile: url, avatar: url } as any));
      showSuccessNotification("Profile photo updated");
    } catch (error: any) {
      showErrorNotification(error.message);
    } finally {
      setIsUploading(false);
    }
  };

  const [editing, setEditing] = useState<keyof ProfileFields | null>(null);
  const [openPhoto, setOpenPhoto] = useState<number | null>(null);
  const [sounds, setSounds] = useState(() => getSoundSettings().messages);
  const onToggleSounds = (on: boolean) => {
    setSounds(on);
    saveSoundSettings({ messages: on });
    if (on) playSendSound(); // So that people hear what they turned on.
  };

  const friends: any[] = Array.from(
    new Map(
      [...(favourites || []), ...(directMessages || []), ...(archiveContacts || [])].map((friend: any) => [
        String(friend.id),
        friend,
      ]),
    ).values(),
  );
  const groups: any[] = channels || [];
  const photos = profileDetails?.media?.list || [];
  const files = profileDetails?.attachedFiles?.list || [];
  const openChats = () => dispatch(changeTab(TABS.CHAT));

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

  const currentStatus = STATUSES.find(s => s.value === status)?.value || STATUS_TYPES.ACTIVE;

  return (
    <div className="om-me">
      <header className="om-panel-head">
        <h2 className="om-panel-head__title">Profile</h2>
      </header>
      <div className="om-me__scroll">
        {isLoading && <SkeletonProfile />}
        <div className="om-bento" hidden={isLoading}>
          <section className="om-tile om-tile--me">
            <TwinkleGrid
              className="om-bento__dots"
              color="#3d3d3d"
              highlight="#b4b4b4"
              denseEdge="right"
              reach={0.85}
            />
            <div className="om-bento__top">
              <label className={classnames("om-bento__photo", { "is-saving": isUploading })} title="Change photo">
                <input
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  className="visually-hidden"
                  aria-label="Change profile photo"
                  disabled={isUploading}
                  onChange={onPickPhoto}
                />
                <Photo src={basicDetails.profile || basicDetails.avatar} name={name} />
                <span className="om-bento__camera" aria-hidden>
                  {isUploading ? <LoaderCircle size={14} className="om-spin" /> : <Camera size={14} />}
                </span>
              </label>
              <button
                type="button"
                className="om-bento__edit"
                aria-label="Edit profile"
                title="Edit profile"
                onClick={() => setEditing("firstName")}
              >
                <PenLine size={16} strokeWidth={1.75} className="om-pen" aria-hidden />
              </button>
            </div>
            <div className="om-bento__id">
              <h1>{name}</h1>
              {fields.title ? (
                <p>{fields.title}</p>
              ) : (
                <button type="button" className="om-bento__add" onClick={() => setEditing("title")}>
                  Add your role
                </button>
              )}
            </div>
          </section>

          <section className="om-tile om-tile--wide">
            <h3>Status</h3>
            <div className="om-bento__statuses" role="radiogroup" aria-label="Status">
              {STATUSES.map(({ value, mood }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={value === currentStatus}
                  onClick={() => value !== currentStatus && save("status", value)}
                >
                  <GroupBot mood={mood} />
                  {value}
                </button>
              ))}
            </div>
          </section>

          <button type="button" className="om-tile om-tile--count" onClick={openChats}>
            <span className="om-bento__faces" aria-hidden>
              {friends.slice(0, FACES_SHOWN).map(friend => (
                <span key={friend.id}>
                  <Photo src={friend.profileImage} name={`${friend.firstName || ""} ${friend.lastName || ""}`} />
                </span>
              ))}
            </span>
            <span className="om-bento__count">
              <b>{friends.length}</b> {friends.length === 1 ? "friend" : "friends"}
            </span>
          </button>

          <button type="button" className="om-tile om-tile--count" onClick={openChats}>
            <span className="om-bento__bots" aria-hidden>
              {groups.slice(0, FACES_SHOWN).map(group => (
                <span key={group.id}>
                  <GroupBot id={group.id} />
                </span>
              ))}
            </span>
            <span className="om-bento__count">
              <b>{groups.length}</b> {groups.length === 1 ? "group" : "groups"}
            </span>
          </button>

          <button type="button" className="om-tile" onClick={() => setEditing("description")}>
            <h3>
              Bio <PenLine size={13} className="om-pen" aria-hidden />
            </h3>
            <p className={classnames("om-bento__bio", { "is-empty": !fields.description })}>
              {fields.description || "Say what you work on."}
            </p>
          </button>

          <button type="button" className="om-tile" onClick={() => setEditing("location")}>
            <h3>
              <MapPin size={13} aria-hidden />
              <span>{fields.location || "Add your location"}</span>
            </h3>
            <span className="om-bento__clock">
              <LocalTime />
              <small>Your local time</small>
            </span>
          </button>

          <section className="om-tile om-tile--wide">
            <h3>Photos you shared</h3>
            {photos.length > 0 ? (
              <div className="om-bento__photos">
                {photos.slice(0, PHOTOS_SHOWN).map((photo: any, index: number) => {
                  const more = index === PHOTOS_SHOWN - 1 ? photos.length - PHOTOS_SHOWN : 0;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      aria-label={more > 0 ? `Open photo ${index + 1}, ${more} more` : `Open photo ${index + 1}`}
                      onClick={() => setOpenPhoto(index)}
                    >
                      <img src={photo.url} alt="" loading="lazy" />
                      {more > 0 && <span>+{more}</span>}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="om-bento__bio is-empty">Photos you send in chats show up here.</p>
            )}
          </section>

          <section className="om-tile om-tile--wide om-tile--rows">
            <CopyRow label="Email" value={basicDetails.email} />
            <CopyRow label="DevFlow tag" value={basicDetails.profileTag} />
          </section>

          <section className="om-tile om-tile--wide om-tile--rows">
            <label className="om-bento__row">
              <span>
                <b>Message sounds</b>
                <small>On this device</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="om-switch"
                checked={sounds}
                onChange={event => onToggleSounds(event.target.checked)}
              />
            </label>
            <div className="om-bento__row">
              <span>
                <b>Password</b>
                <small>At least 8 characters</small>
              </span>
              <Link to="/auth-changepassword" className="om-set-btn">
                Change
              </Link>
            </div>
          </section>

          {files.length > 0 && (
            <section className="om-tile om-tile--full">
              <h3>Files you shared</h3>
              <div className="om-bento__files">
                {files.map((file: any) => (
                  <a
                    key={file.id}
                    href={file.downloadUrl}
                    download={file.fileName}
                    onClick={event => {
                      if (file.downloadUrl && file.downloadUrl !== "#") return;
                      event.preventDefault();
                      showErrorNotification("This is a sample file, so there is nothing to download.");
                    }}
                  >
                    <FileText size={16} aria-hidden />
                    <span>{file.fileName}</span>
                    <small>{file.size}</small>
                    <Download size={14} aria-label="Download" />
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
        {/* Last, so that nobody hits it by accident. */}
        <footer className="om-me__out">
          <span>
            <b>Signed in as</b>
            <small>{basicDetails.email || name}</small>
          </span>
          <a href="/logout" className="om-set-btn">
            <LogOut size={14} aria-hidden /> Log out
          </a>
        </footer>
      </div>

      {editing && (
        <EditProfile saved={fields} focus={editing} onSave={onSaveDetails} onClose={() => setEditing(null)} />
      )}
      {openPhoto !== null && (
        <LightBox
          isOpen
          images={photos.map((photo: any) => ({ id: photo.id, downloadLink: photo.url }))}
          defaultIdx={openPhoto}
          onClose={() => setOpenPhoto(null)}
        />
      )}
    </div>
  );
};

export default Index;
