import React, { useEffect, useState } from "react";
import classnames from "classnames";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import { Camera, Check, ChevronDown, ImagePlus, LoaderCircle } from "lucide-react";

import { STATUS_TYPES } from "../../../constants";
import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { PhotoKind, savePhoto } from "./photo";

const STATUSES = [
  { value: STATUS_TYPES.ACTIVE, tone: "active" },
  { value: STATUS_TYPES.AWAY, tone: "away" },
  { value: STATUS_TYPES.DO_NOT_DISTURB, tone: "busy" },
];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "?";

interface ProfileHeroProps {
  name: string;
  /** Role and location, when set. */
  summary: string;
  photo?: string;
  cover?: string;
  status?: string;
  friendCount: number;
  groupCount: number;
  onChangeStatus: (status: STATUS_TYPES) => void;
  onPhotoSaved: (kind: PhotoKind, url: string) => void;
}

/** Cover, photo, name and status: what other people see first. */
const ProfileHero = ({
  name,
  summary,
  photo,
  cover,
  status,
  friendCount,
  groupCount,
  onChangeStatus,
  onPhotoSaved,
}: ProfileHeroProps) => {
  const [statusOpen, setStatusOpen] = useState(false);
  const [saving, setSaving] = useState<PhotoKind | null>(null);
  const [broken, setBroken] = useState<Record<PhotoKind, boolean>>({ avatar: false, cover: false });
  useEffect(() => setBroken(now => ({ ...now, avatar: false })), [photo]);
  useEffect(() => setBroken(now => ({ ...now, cover: false })), [cover]);

  const current = STATUSES.find(s => s.value === status) || STATUSES[0];

  const onPick = (kind: PhotoKind) => async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be picked again after an error
    if (!file || saving) return;
    setSaving(kind);
    try {
      onPhotoSaved(kind, await savePhoto(file, kind));
      showSuccessNotification(kind === "avatar" ? "Profile photo updated" : "Cover updated");
    } catch (error: any) {
      showErrorNotification(error.message);
    } finally {
      setSaving(null);
    }
  };
  const picker = (kind: PhotoKind, label: string) => (
    <input
      type="file"
      accept="image/png, image/jpeg, image/webp"
      className="visually-hidden"
      aria-label={label}
      disabled={!!saving}
      onChange={onPick(kind)}
    />
  );

  return (
    <section className="om-hero">
      <div className="om-hero__cover">
        {cover && !broken.cover && (
          <img src={cover} alt="" onError={() => setBroken(now => ({ ...now, cover: true }))} />
        )}
        <label className="om-hero__cover-btn">
          {picker("cover", "Change cover")}
          {saving === "cover" ? <LoaderCircle size={14} className="om-spin" /> : <ImagePlus size={14} />}
          {saving === "cover" ? "Saving…" : "Change cover"}
        </label>
      </div>

      <div className="om-hero__body">
        <label className={classnames("om-hero__photo", { "is-saving": saving === "avatar" })} title="Change photo">
          {picker("avatar", "Change profile photo")}
          {photo && !broken.avatar ? (
            <img
              src={photo}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBroken(now => ({ ...now, avatar: true }))}
            />
          ) : (
            <span className="om-hero__initials">{initialsOf(name)}</span>
          )}
          <span className="om-hero__photo-btn" aria-hidden>
            {saving === "avatar" ? <LoaderCircle size={14} className="om-spin" /> : <Camera size={14} />}
          </span>
        </label>

        <div className="om-hero__text">
          <h1 className="om-hero__name">{name}</h1>
          {summary && <p className="om-hero__summary">{summary}</p>}
          <p className="om-hero__counts">
            <b>{friendCount}</b> {friendCount === 1 ? "friend" : "friends"}
            <span aria-hidden>·</span>
            <b>{groupCount}</b> {groupCount === 1 ? "group" : "groups"}
          </p>
        </div>

        <Dropdown className="om-hero__status" isOpen={statusOpen} toggle={() => setStatusOpen(open => !open)}>
          <DropdownToggle tag="button" type="button" className="om-set-btn" aria-label={`Status: ${current.value}`}>
            <span className={`om-status-dot is-${current.tone}`} aria-hidden />
            {current.value}
            <ChevronDown size={14} aria-hidden />
          </DropdownToggle>
          <DropdownMenu end className="app-menu">
            {STATUSES.map(({ value, tone }) => (
              <DropdownItem key={value} className="app-menu__item" onClick={() => onChangeStatus(value)}>
                <span className={`om-status-dot is-${tone}`} aria-hidden />
                {value}
                {value === current.value && <Check size={14} className="om-hero__check" aria-label="Current" />}
              </DropdownItem>
            ))}
          </DropdownMenu>
        </Dropdown>
      </div>
    </section>
  );
};

export default ProfileHero;
