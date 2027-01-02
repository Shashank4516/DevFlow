import React, { useEffect, useRef, useState } from "react";
import { Modal } from "reactstrap";

import { PersonAvatar, type PickerPerson } from "./BoardModal";
import { LabelSelect } from "./LabelSelect";
import { PillSelect } from "./PillSelect";
import { StatusIcon } from "./StatusIcon";

export const SUBMIT_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ ↵" : "Ctrl ↵";

interface NewTaskComposerProps<S extends string> {
  isOpen: boolean;
  onClose: () => void;
  projectName?: string;
  title: string;
  onTitleChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  statuses: { id: S; label: string }[];
  status: S;
  onStatusChange: (value: S) => void;
  people: PickerPerson[];
  assignee: number | "";
  onAssigneeChange: (value: number | "") => void;
  labels: string[];
  onLabelsChange: (value: string[]) => void;
  usedLabels: string[];
  onSuggest: () => void;
  /** Why the current assignee was suggested. */
  suggestionReason?: string;
  isBusy: boolean;
  /** Resolves to true once the task is saved. */
  onCreate: () => Promise<boolean>;
}

/** New task, written like a note: a borderless title and details, with the rest as pills. */
export const NewTaskComposer = <S extends string>({
  isOpen,
  onClose,
  projectName,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  statuses,
  status,
  onStatusChange,
  people,
  assignee,
  onAssigneeChange,
  labels,
  onLabelsChange,
  usedLabels,
  onSuggest,
  suggestionReason,
  isBusy,
  onCreate,
}: NewTaskComposerProps<S>) => {
  const titleRef = useRef<HTMLInputElement>(null);
  const [createAnother, setCreateAnother] = useState(false);
  const [added, setAdded] = useState("");
  const canSubmit = !!title.trim() && !isBusy;

  useEffect(() => {
    if (isOpen) setAdded("");
  }, [isOpen]);

  const submit = async () => {
    if (!canSubmit) return;
    const name = title.trim();
    if (!(await onCreate())) return;
    if (createAnother) {
      setAdded(name);
      titleRef.current?.focus();
    } else {
      onClose();
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      toggle={onClose}
      centered
      scrollable
      autoFocus={false}
      labelledBy="tm-composer-heading"
      onOpened={() => titleRef.current?.focus()}
      className="tm-modal tm-composer"
      contentClassName="tm-modal__card"
    >
      <form
        className="tm-modal__form"
        onSubmit={event => {
          event.preventDefault();
          void submit();
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.defaultPrevented) {
            event.preventDefault();
            void submit();
          }
        }}
      >
        <div className="tm-composer__head">
          <h2 className="tm-composer__crumbs" id="tm-composer-heading">
            {projectName && (
              <>
                <span>{projectName}</span>
                <i className="bx bx-chevron-right" aria-hidden="true" />
              </>
            )}
            New task
          </h2>
          <button type="button" className="tm-modal__close" aria-label="Close" onClick={onClose}>
            <i className="bx bx-x" />
          </button>
        </div>

        <div className="tm-composer__body">
          <input
            ref={titleRef}
            type="text"
            className="tm-composer__title"
            placeholder="Task title"
            aria-label="Title"
            autoComplete="off"
            readOnly={isBusy}
            value={title}
            onChange={event => {
              onTitleChange(event.target.value);
              setAdded("");
            }}
          />
          <textarea
            className="tm-composer__details"
            rows={4}
            placeholder="Add more detail…"
            aria-label="Description, optional"
            readOnly={isBusy}
            value={description}
            onChange={event => onDescriptionChange(event.target.value)}
          />
        </div>

        <div className="tm-composer__pills">
          <PillSelect
            label="Status"
            options={statuses.map(s => ({
              value: s.id,
              label: s.label,
              media: <StatusIcon status={s.id} />,
            }))}
            value={status}
            onChange={onStatusChange}
          />
          <PillSelect<number | "">
            label="Assignee"
            searchPlaceholder="Search people…"
            options={[
              { value: "", label: "Unassigned", media: <PersonAvatar /> },
              ...people.map((person, index) => ({
                value: person.id,
                label: person.name,
                media: <PersonAvatar name={person.name} image={person.image} index={index} />,
              })),
            ]}
            value={assignee}
            onChange={onAssigneeChange}
          />
          <LabelSelect value={labels} onChange={onLabelsChange} used={usedLabels} />
          <button
            type="button"
            className="tm-modal__pill is-quiet"
            title="Picks the teammate with the fewest open tasks"
            onClick={onSuggest}
          >
            <i className="bx bx-user-plus" aria-hidden="true" />
            Auto-assign
          </button>
        </div>

        <div className="tm-composer__foot">
          <label className="tm-composer__another">
            <input
              type="checkbox"
              role="switch"
              checked={createAnother}
              onChange={event => setCreateAnother(event.target.checked)}
            />
            <span className="tm-composer__switch" aria-hidden="true" />
            Create another
          </label>
          <span className="tm-composer__note" role="status">
            {added ? `Added “${added}”` : suggestionReason}
          </span>
          <button type="submit" className="tm-modal__btn is-primary" disabled={!canSubmit}>
            {isBusy ? "Creating…" : "Create task"}
            <kbd aria-hidden="true">{SUBMIT_KEYS}</kbd>
          </button>
        </div>
      </form>
    </Modal>
  );
};
