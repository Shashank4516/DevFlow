import React, { useState } from "react";

import { SUBMIT_KEYS } from "../Stack/NewTaskComposer";

export type ProfileFields = {
  firstName: string;
  lastName: string;
  title: string;
  location: string;
  description: string;
};
const BIO_MAX = 500;

interface ProfileFormProps {
  saved: ProfileFields;
  /** Resolves to true once it is stored. */
  onSave: (fields: ProfileFields) => Promise<boolean>;
}

/** The details people can edit. They are always open; Save appears once something differs. */
const ProfileForm = ({ saved, onSave }: ProfileFormProps) => {
  // Only what was changed, so details that arrive later still show up in the other fields.
  const [edits, setEdits] = useState<Partial<ProfileFields>>({});
  const [isSaving, setIsSaving] = useState(false);
  const fields: ProfileFields = { ...saved, ...edits };
  const isDirty = (Object.keys(edits) as (keyof ProfileFields)[]).some(key => edits[key] !== saved[key]);
  const nameMissing = !fields.firstName.trim();

  const field = (key: keyof ProfileFields) => ({
    id: `profile-${key}`,
    value: fields[key],
    readOnly: isSaving,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setEdits(now => ({ ...now, [key]: event.target.value })),
  });

  const save = async () => {
    if (!isDirty || nameMissing || isSaving) return;
    setIsSaving(true);
    const trimmed = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, value.trim()]),
    ) as ProfileFields;
    if (await onSave(trimmed)) setEdits({});
    setIsSaving(false);
  };

  return (
    <form
      className="om-set-card om-pform"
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
      <div className="om-pform__grid">
        <div className="om-pform__field">
          <label htmlFor="profile-firstName">First name</label>
          <input
            {...field("firstName")}
            type="text"
            autoComplete="given-name"
            maxLength={100}
            aria-invalid={nameMissing && isDirty}
            aria-describedby={nameMissing && isDirty ? "profile-name-error" : undefined}
          />
          {nameMissing && isDirty && (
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

      {isDirty && (
        <div className="om-pform__bar">
          <span role="status">Unsaved changes</span>
          <button type="button" className="om-set-btn" disabled={isSaving} onClick={() => setEdits({})}>
            Discard
          </button>
          <button
            type="submit"
            className="om-set-btn is-primary"
            disabled={nameMissing || isSaving}
            title={`Save (${SUBMIT_KEYS})`}
          >
            {isSaving ? "Saving…" : "Save changes"}
          </button>
        </div>
      )}
    </form>
  );
};

export default ProfileForm;
