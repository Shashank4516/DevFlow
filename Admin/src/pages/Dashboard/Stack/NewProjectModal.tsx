import React, { useState } from "react";

import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { BoardModal } from "./BoardModal";

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}

export const NewProjectModal = ({ isOpen, onClose, onCreate }: NewProjectModalProps) => {
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsSaving(true);
    try {
      await onCreate(trimmed);
      setName("");
      onClose();
      showSuccessNotification(`Project "${trimmed}" created.`);
    } catch {
      showErrorNotification("Could not create the project. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BoardModal
      isOpen={isOpen}
      onClose={onClose}
      title="New project"
      subtitle="A board for your team's tasks."
      submitLabel="Create project"
      canSubmit={!!name.trim()}
      isBusy={isSaving}
      onSubmit={submit}
    >
      <div className="tm-modal__field">
        <label className="tm-modal__label" htmlFor="tm-project-name">
          Project name
        </label>
        <input
          id="tm-project-name"
          data-autofocus
          type="text"
          placeholder="e.g. Website redesign"
          autoComplete="off"
          value={name}
          onChange={e => setName(e.target.value)}
        />
      </div>
    </BoardModal>
  );
};
