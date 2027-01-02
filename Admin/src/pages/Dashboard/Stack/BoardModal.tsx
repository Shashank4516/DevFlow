import React, { useRef, useState } from "react";
import classnames from "classnames";
import { Modal } from "reactstrap";

interface BoardModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  submitLabel: string;
  canSubmit: boolean;
  isBusy?: boolean;
  onSubmit: () => void;
  className?: string;
  children: React.ReactNode;
}

/** The shared card for adding things on the Stack board, after shadcn's Dialog. */
export const BoardModal = ({
  isOpen,
  onClose,
  title,
  subtitle,
  submitLabel,
  canSubmit,
  isBusy,
  onSubmit,
  className,
  children,
}: BoardModalProps) => {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <Modal
      isOpen={isOpen}
      toggle={onClose}
      centered
      scrollable
      autoFocus={false}
      onOpened={() =>
        formRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus()
      }
      className={classnames("tm-modal", className)}
      contentClassName="tm-modal__card"
    >
      <form
        ref={formRef}
        className="tm-modal__form"
        onSubmit={event => {
          event.preventDefault();
          if (canSubmit && !isBusy) onSubmit();
        }}
      >
        <div className="tm-modal__head">
          <div className="tm-modal__heading">
            <h2 className="tm-modal__title">{title}</h2>
            {subtitle && <p className="tm-modal__subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="tm-modal__close" aria-label="Close" onClick={onClose}>
            <i className="bx bx-x" />
          </button>
        </div>
        <div className="tm-modal__body">{children}</div>
        <div className="tm-modal__foot">
          <button type="button" className="tm-modal__btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="tm-modal__btn is-primary" disabled={!canSubmit || isBusy}>
            {isBusy ? "Saving…" : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export type PickerPerson = {
  id: number;
  name: string;
  image?: string;
};

const AVATAR_COLORS = ["#262626", "#404040", "#525252", "#6b6b6b", "#737373"];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join("") || "?";

/** Photo, initials, or a person outline for "Unassigned" (no name). */
export const PersonAvatar = ({ name, image, index = 0 }: { name?: string; image?: string; index?: number }) => {
  if (image) return <img src={image} alt="" className="tm-modal__avatar" />;
  if (!name) {
    return (
      <span className="tm-modal__avatar tm-modal__avatar--none" aria-hidden="true">
        <i className="bx bx-user" />
      </span>
    );
  }
  return (
    <span
      className="tm-modal__avatar"
      style={{ background: AVATAR_COLORS[index % AVATAR_COLORS.length] }}
      aria-hidden="true"
    >
      {initialsOf(name)}
    </span>
  );
};

interface PersonPickerProps {
  label: string;
  people: PickerPerson[];
  value: number | "";
  onChange: (value: number | "") => void;
  /** Adds an "Unassigned" row. */
  allowNone?: boolean;
  emptyText?: string;
}

export const PersonPicker = ({
  label,
  people,
  value,
  onChange,
  allowNone,
  emptyText,
}: PersonPickerProps) => {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const shown = people.filter(person => person.name.toLowerCase().includes(term));
  const radioName = `tm-person-${label}`;

  return (
    <div className="tm-modal__field">
      <div className="tm-modal__label-row">
        <span className="tm-modal__label">{label}</span>
      </div>
      <div className="tm-modal__command">
        {people.length > 5 && (
          <div className="tm-modal__search">
            <i className="bx bx-search" />
            <input
              type="text"
              placeholder="Search people…"
              aria-label={`Search ${label.toLowerCase()}`}
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>
        )}
        <ul className="tm-modal__people" role="radiogroup" aria-label={label}>
          {allowNone && !term && (
            <li>
              <label className={classnames("tm-modal__person", { "is-selected": value === "" })}>
                <input
                  type="radio"
                  name={radioName}
                  checked={value === ""}
                  onChange={() => onChange("")}
                />
                <PersonAvatar />
                <span className="tm-modal__person-name">Unassigned</span>
                <i className="bx bx-check" aria-hidden="true" />
              </label>
            </li>
          )}
          {shown.map((person, index) => (
            <li key={person.id}>
              <label className={classnames("tm-modal__person", { "is-selected": value === person.id })}>
                <input
                  type="radio"
                  name={radioName}
                  checked={value === person.id}
                  onChange={() => onChange(person.id)}
                />
                <PersonAvatar name={person.name} image={person.image} index={index} />
                <span className="tm-modal__person-name">{person.name}</span>
                <i className="bx bx-check" aria-hidden="true" />
              </label>
            </li>
          ))}
          {people.length === 0 && !allowNone && emptyText && (
            <li className="tm-modal__empty">{emptyText}</li>
          )}
          {people.length > 0 && term && shown.length === 0 && (
            <li className="tm-modal__empty">Nobody matches “{search.trim()}”.</li>
          )}
        </ul>
      </div>
    </div>
  );
};
