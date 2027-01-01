import React from "react";
import { CornerUpLeft, X } from "lucide-react";

// interface
import { MessagesTypes } from "../../../../data/messages";

// hooks
import { useProfile } from "../../../../hooks";
import { messageSummary } from "../RepliedMessage";

interface ReplyProps {
  reply: null | MessagesTypes | undefined;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  chatUserDetails: any;
}

/** The message you are answering, on top of the text in the message box. */
const Reply = ({ reply, onSetReplyData, chatUserDetails }: ReplyProps) => {
  const { userProfile } = useProfile();
  if (!reply) return null;
  const isMine = String(reply.meta.sender) === String(userProfile?.id ?? userProfile?.uid);
  const person = chatUserDetails?.firstName ? chatUserDetails : reply.meta.userData;
  const name = isMine ? "yourself" : `${person?.firstName || ""} ${person?.lastName || ""}`.trim();

  return (
    <div className="om-composer__reply">
      <CornerUpLeft size={14} aria-hidden />
      <span className="om-composer__reply-text">
        Replying to <strong>{name}</strong>
        <span>{messageSummary(reply)}</span>
      </span>
      <button type="button" onClick={() => onSetReplyData(null)} aria-label="Cancel reply" title="Cancel reply">
        <X size={14} />
      </button>
    </div>
  );
};

export default Reply;
