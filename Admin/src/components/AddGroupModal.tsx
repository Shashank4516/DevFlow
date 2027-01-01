import React, { useMemo, useRef, useState } from "react";
import { ChevronRight, Hash, UserPlus, X } from "lucide-react";
import { Modal } from "reactstrap";

// interfaces
import { CreateChannelPostData } from "../redux/actions";
import { UserTypes } from "../data/chat";

import { PersonAvatar } from "../pages/Dashboard/Stack/BoardModal";
import { SUBMIT_KEYS } from "../pages/Dashboard/Stack/NewTaskComposer";
import { PillSelect } from "../pages/Dashboard/Stack/PillSelect";

interface AddGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateChannel: (params: CreateChannelPostData) => void;
  friends: Array<UserTypes>;
  isBusy: boolean;
}

/** New group, in the same card as New task: a borderless name and description, with members as pills. */
const AddGroupModal = ({ isOpen, onClose, onCreateChannel, friends, isBusy }: AddGroupModalProps) => {
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);

  const people = useMemo(
    () =>
      (friends || [])
        .filter(friend => friend.id != null)
        .map((friend, index) => {
          const label = `${friend.firstName || ""} ${friend.lastName || ""}`.trim() || "Unknown";
          return {
            id: friend.id,
            value: String(friend.id),
            label,
            media: <PersonAvatar name={label} image={friend.profileImage} index={index} />,
          };
        }),
    [friends],
  );
  // In the order they were added.
  const members = memberIds.flatMap(id => people.find(person => person.value === id) ?? []);

  const onToggleMember = (id: string) =>
    setMemberIds(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]));

  const hasName = !!name.trim();
  const canSubmit = hasName && members.length > 0 && !isBusy;
  const hint = !hasName
    ? "Name the group to create it"
    : !members.length
      ? "Add at least one member"
      : `${members.length + 1} people, including you`;

  const submit = () => {
    if (!canSubmit) return;
    onCreateChannel({
      id: "",
      name: name.trim(),
      members: members.map(member => member.id),
      description: description.trim(),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      toggle={onClose}
      centered
      scrollable
      autoFocus={false}
      labelledBy="new-group-heading"
      onOpened={() => nameRef.current?.focus()}
      className="tm-modal tm-composer"
      contentClassName="tm-modal__card"
    >
      <form
        className="tm-modal__form"
        onSubmit={event => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.defaultPrevented) {
            event.preventDefault();
            submit();
          }
        }}
      >
        <div className="tm-composer__head">
          <h2 className="tm-composer__crumbs" id="new-group-heading">
            <span>Chats</span>
            <ChevronRight size={14} aria-hidden />
            New group
          </h2>
          <button type="button" className="tm-modal__close" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="tm-composer__body">
          <div className="tm-composer__name">
            <Hash size={18} aria-hidden />
            <input
              ref={nameRef}
              type="text"
              className="tm-composer__title"
              placeholder="Group name"
              aria-label="Group name"
              autoComplete="off"
              maxLength={100}
              readOnly={isBusy}
              value={name}
              onChange={event => setName(event.target.value)}
            />
          </div>
          <textarea
            className="tm-composer__details"
            rows={3}
            placeholder="What is this group for?"
            aria-label="Description, optional"
            maxLength={1000}
            readOnly={isBusy}
            value={description}
            onChange={event => setDescription(event.target.value)}
          />
        </div>

        <div className="tm-composer__pills">
          {people.length > 0 ? (
            // First in the row, so its list stays put while people are added after it.
            <PillSelect
              label="Members"
              searchPlaceholder="Search people…"
              options={people}
              values={memberIds}
              onChange={onToggleMember}
              trigger={
                <>
                  <UserPlus size={14} aria-hidden />
                  Add members
                </>
              }
            />
          ) : (
            <p className="tm-composer__empty">No friends to add yet. Find people in the People tab first.</p>
          )}
          {members.map(member => (
            <span key={member.value} className="tm-composer__member">
              {member.media}
              <span>{member.label}</span>
              <button
                type="button"
                disabled={isBusy}
                aria-label={`Remove ${member.label}`}
                onClick={() => onToggleMember(member.value)}
              >
                <X size={13} />
              </button>
            </span>
          ))}
        </div>

        <div className="tm-composer__foot">
          <span className="tm-composer__note is-start" role="status">
            {hint}
          </span>
          <button type="submit" className="tm-modal__btn is-primary" disabled={!canSubmit}>
            {isBusy ? "Creating…" : "Create group"}
            <kbd aria-hidden="true">{SUBMIT_KEYS}</kbd>
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default AddGroupModal;
