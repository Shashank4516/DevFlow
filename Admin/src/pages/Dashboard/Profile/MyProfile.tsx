import React, { useEffect, useState } from "react";
import classNames from "classnames";
import { Dropdown, DropdownToggle, DropdownMenu, DropdownItem } from "reactstrap";

import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { BasicDetailsTypes } from "../../../data/myProfile";
import { updateProfileImagesDataUrls } from "../../../api/profile";
import { STATUS_TYPES } from "../../../constants";

export const copyToClipboard = async (text: string, label: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showSuccessNotification(`${label} copied.`);
  } catch {
    // Some browsers block the clipboard. The text is still on screen to select by hand.
  }
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "?";

const STATUSES = [
  { value: STATUS_TYPES.ACTIVE, className: "" },
  { value: STATUS_TYPES.AWAY, className: "is-away" },
  { value: STATUS_TYPES.DO_NOT_DISTURB, className: "is-busy" },
];
const statusClass = (status?: string) =>
  STATUSES.find(s => s.value === status)?.className || "";

/** Reads a picked image, shows it at once and saves it. Returns the saved URL, or null. */
const readAndUpload = (
  file: File,
  field: "avatar" | "cover",
  onPreview: (src: string) => void,
): Promise<string | null> =>
  new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      onPreview(src);
      updateProfileImagesDataUrls({ [field]: src })
        .then((res: any) => resolve((field === "avatar" ? res?.profile_image : res?.cover_image) || null))
        .catch((error: any) => {
          showErrorNotification(typeof error === "string" ? error : "Couldn't save the picture. Try again.");
          resolve(null);
        });
    };
    reader.readAsDataURL(file);
  });

interface MyProfileProps {
  basicDetails: BasicDetailsTypes;
  status?: string;
  friendCount: number;
  groupCount: number;
  onEdit: () => void;
  onChangeData: (field: string, value: any) => void;
}

const MyProfile = ({
  basicDetails,
  status,
  friendCount,
  groupCount,
  onEdit,
  onChangeData,
}: MyProfileProps) => {
  const fullName =
    `${basicDetails?.firstName || ""} ${basicDetails?.lastName || ""}`.trim() ||
    basicDetails?.fullName ||
    "Your name";
  const tag = basicDetails?.profileTag;
  const about = basicDetails?.description?.trim();

  // Local copies so a new picture shows immediately, before the upload finishes.
  const [photo, setPhoto] = useState(basicDetails?.profile || basicDetails?.avatar || "");
  const [cover, setCover] = useState(basicDetails?.coverImage || "");
  const [photoFailed, setPhotoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  useEffect(() => {
    setPhoto(basicDetails?.profile || basicDetails?.avatar || "");
    setPhotoFailed(false);
  }, [basicDetails?.profile, basicDetails?.avatar]);
  useEffect(() => {
    setCover(basicDetails?.coverImage || "");
    setCoverFailed(false);
  }, [basicDetails?.coverImage]);

  const onPick = (field: "avatar" | "cover") => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be picked again after an error
    if (!file) return;
    const saved = await readAndUpload(file, field, src => {
      if (field === "avatar") {
        setPhoto(src);
        setPhotoFailed(false);
      } else {
        setCover(src);
        setCoverFailed(false);
      }
    });
    if (saved) {
      onChangeData("basicDetails", {
        ...basicDetails,
        ...(field === "avatar" ? { profile: saved, avatar: saved } : { coverImage: saved }),
      });
    }
  };

  const [statusOpen, setStatusOpen] = useState(false);

  return (
    <>
      <div className="my-profile__cover">
        {cover && !coverFailed && (
          <img src={cover} alt="" onError={() => setCoverFailed(true)} />
        )}
        <div className="my-profile__cover-bar">
          <h4>My Profile</h4>
          <div className="my-profile__cover-actions">
            <label className="my-profile__chip" title="Change cover">
              <input
                type="file"
                accept="image/png, image/jpeg, image/webp"
                className="visually-hidden"
                onChange={onPick("cover")}
              />
              <i className="bx bx-image-alt" />
            </label>
            <button type="button" className="my-profile__chip" onClick={onEdit}>
              <i className="bx bx-pencil" /> Edit
            </button>
          </div>
        </div>
      </div>

      <div className="my-profile__identity">
        <label className="my-profile__photo-wrap" title="Change photo">
          <input
            type="file"
            accept="image/png, image/jpeg, image/webp"
            className="visually-hidden"
            onChange={onPick("avatar")}
          />
          {photo && !photoFailed ? (
            <img
              src={photo}
              alt=""
              className="my-profile__photo"
              referrerPolicy="no-referrer"
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <span className="my-profile__photo my-profile__photo--initials">
              {initialsOf(fullName)}
            </span>
          )}
          <span className="my-profile__photo-edit">
            <i className="bx bxs-camera" />
          </span>
        </label>

        <h5 className="my-profile__name">{fullName}</h5>
        {tag && (
          <button
            type="button"
            className="my-profile__tag"
            title="Copy your tag"
            onClick={() => copyToClipboard(tag, "Tag")}
          >
            {tag} <i className="bx bx-copy" />
          </button>
        )}

        <Dropdown isOpen={statusOpen} toggle={() => setStatusOpen(open => !open)}>
          <DropdownToggle
            tag="button"
            type="button"
            className={classNames("my-profile__status", statusClass(status))}
            title="Change status"
          >
            <i />
            {status || STATUS_TYPES.ACTIVE}
            <span className="bx bx-chevron-down my-profile__status-caret" />
          </DropdownToggle>
          <DropdownMenu className="my-profile__status-menu">
            {STATUSES.map(s => (
              <DropdownItem
                key={s.value}
                active={s.value === status}
                onClick={() => onChangeData("status", s.value)}
              >
                <span className={classNames("my-profile__dot", s.className)} />
                {s.value}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>

        {about && <p className="my-profile__about">{about}</p>}
      </div>

      <div className="my-profile__stats">
        <div>
          <strong>{friendCount}</strong>
          <span>{friendCount === 1 ? "Friend" : "Friends"}</span>
        </div>
        <div>
          <strong>{groupCount}</strong>
          <span>{groupCount === 1 ? "Group" : "Groups"}</span>
        </div>
      </div>
    </>
  );
};

export default MyProfile;
