import React, { useState } from "react";
import { Modal } from "reactstrap";
import { ChevronRight, X } from "lucide-react";

import { SUBMIT_KEYS } from "../Stack/NewTaskComposer";

export type ProfileFields = {
  firstName: string;
  lastName: string;
  title: string;
  location: string;
  description: string;
};
const BIO_MAX = 500;

interface EditProfileProps {
  saved: ProfileFields;
  /** The field to start in: the one whose tile was clicked. */
  focus: keyof ProfileFields;
  /** Resolves to true once it is stored. */
  onSave: (fields: ProfileFields) => Promise<boolean>;
  onClose: () => void;
}

/** Edits the details on the profile, in the same card as New task and New group. */
const EditProfile = ({ saved, focus, onSave, onClose }: EditProfileProps) => {
  const [fields, setFields] = useState(saved);
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = (Object.keys(saved) as (keyof ProfileFields)[]).some(key => fields[key] !== saved[key]);
  const nameMissing = !fields.firstName.trim();

  const field = (key: keyof ProfileFields) => ({
    id: `profile-${key}`,
    value: fields[key],
    readOnly: isSaving,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setFields(now => ({ ...now, [key]: event.target.value })),
  });

  const save = async () => {
    if (!isDirty || nameMissing || isSaving) return;
    setIsSaving(true);
    const trimmed = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, value.trim()]),
    ) as ProfileFields;
    if (await onSave(trimmed)) onClose();
    else setIsSaving(false);
  };

  return (
    <Modal
      isOpen
      toggle={isSaving ? undefined : onClose}
      // A click beside the card, or Esc, must not throw away what was typed.
      backdrop={isDirty ? "static" : true}
      keyboard={!isDirty}
      centered
      scrollable
      autoFocus={false}
      labelledBy="edit-profile-heading"
      onOpened={() => document.getElementById(`profile-${focus}`)?.focus()}
      className="tm-modal tm-composer"
      contentClassName="tm-modal__card"
    >
      <form
        className="tm-modal__form"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            save();
          }
        }}
      >
        <div className="tm-composer__head">
          <h2 className="tm-composer__crumbs" id="edit-profile-heading">
            <span>Profile</span>
            <ChevronRight size={14} aria-hidden />
            Edit
          </h2>
          <button type="button" className="tm-modal__close" aria-label="Close" disabled={isSaving} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="tm-composer__body">
          <div className="om-pform__grid">
            <div className="om-pform__field">
              <label htmlFor="profile-firstName">First name</label>
              <input
                {...field("firstName")}
                type="text"
                autoComplete="given-name"
                maxLength={100}
                aria-invalid={nameMissing}
                aria-describedby={nameMissing ? "profile-name-error" : undefined}
              />
              {nameMissing && (
                <p className="om-pform__error" id="profile-name-error">
                  Your first name can't be empty.
                </p>
              )}
            </div>
            <div className="om-pform__field">
              <label htmlFor="profile-lastName">Last name</label>
              <input {...field("lastName")} type="text" autoComplete="family-name" maxLength={100} />
            </div>
            <div className="om-pform__field">
              <label htmlFor="profile-title">Role</label>
              <input
                {...field("title")}
                type="text"
                autoComplete="organization-title"
                placeholder="e.g., Frontend developer"
                maxLength={100}
              />
            </div>
            <div className="om-pform__field">
              <label htmlFor="profile-location">Location</label>
              <input {...field("location")} type="text" placeholder="City, country" maxLength={100} />
            </div>
            <div className="om-pform__field om-pform__field--wide">
              <label htmlFor="profile-description">
                Bio
                <span>
                  {fields.description.length}/{BIO_MAX}
                </span>
              </label>
              <textarea
                {...field("description")}
                rows={3}
                placeholder="What do you work on?"
                maxLength={BIO_MAX}
              />
            </div>
          </div>
        </div>

        <div className="tm-composer__foot">
          <button type="submit" className="tm-modal__btn is-primary om-pform__save" disabled={!isDirty || nameMissing || isSaving}>
            {isSaving ? "Saving…" : "Save changes"}
            <kbd aria-hidden="true">{SUBMIT_KEYS}</kbd>
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default EditProfile;
