import React, { useEffect, useState } from "react";

import { getDirectMessages, inviteProjectMember, type StackMember } from "../../../api";
import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";
import { BoardModal, PersonPicker } from "./BoardModal";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  members: StackMember[];
  onInvited: () => void;
}

/** Adds one of my friends to the project. */
export const InviteModal = ({ isOpen, onClose, projectId, members, onInvited }: InviteModalProps) => {
  const [friends, setFriends] = useState<any[] | null>(null);
  const [friendId, setFriendId] = useState<number | "">("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    let isCurrent = true;
    setFriendId("");
    Promise.resolve(getDirectMessages() as unknown)
      .then(list => isCurrent && setFriends(Array.isArray(list) ? list : []))
      .catch(() => isCurrent && setFriends([]));
    return () => {
      isCurrent = false;
    };
  }, [isOpen]);

  const memberIds = new Set(members.map(m => Number(m.user_id)));
  const people = (friends ?? [])
    .filter(friend => Number(friend.id) && !memberIds.has(Number(friend.id)))
    .map(friend => ({
      id: Number(friend.id),
      name: [friend.firstName, friend.lastName].filter(Boolean).join(" ").trim() || `User ${friend.id}`,
      image: friend.profileImage,
    }));

  const invite = async () => {
    if (friendId === "") return;
    setIsSaving(true);
    try {
      await inviteProjectMember(projectId, friendId);
      onInvited();
      onClose();
      showSuccessNotification("Teammate added to the project.");
    } catch {
      showErrorNotification("Could not add your teammate. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <BoardModal
      isOpen={isOpen}
      onClose={onClose}
      title="Add teammate"
      subtitle="They'll be able to see and work on this board."
      submitLabel="Add to project"
      canSubmit={friendId !== ""}
      isBusy={isSaving}
      onSubmit={invite}
    >
      <PersonPicker
        label="Friends"
        people={people}
        value={friendId}
        onChange={setFriendId}
        emptyText={
          friends
            ? "All your friends are already on this project. Use People to connect with more."
            : "Loading your friends…"
        }
      />
    </BoardModal>
  );
};
