import React from "react";
import { X } from "lucide-react";

// interface
import { MessagesTypes } from "../../../../data/messages";

// hooks
import { useProfile } from "../../../../hooks";
import { goToQuoted, QuoteContent } from "../RepliedMessage";

interface ReplyProps {
  reply: null | MessagesTypes | undefined;
  onSetReplyData: (reply: null | MessagesTypes | undefined) => void;
  chatUserDetails: any;
}

/** The message you are answering, on top of the text in the message box. Escape cancels too. */
const Reply = ({ reply, onSetReplyData, chatUserDetails }: ReplyProps) => {
  const { userProfile } = useProfile();
  if (!reply) return null;
  const isMine = String(reply.meta.sender) === String(userProfile?.id ?? userProfile?.uid);
  const person = chatUserDetails?.firstName ? chatUserDetails : reply.meta.userData;
  const name = isMine ? "yourself" : `${person?.firstName || ""} ${person?.lastName || ""}`.trim();

  return (
    <div className="om-composer__reply">
      <button
        type="button"
        className="om-quote"
        onClick={() => goToQuoted(reply)}
        title="Go to this message"
      >
        <QuoteContent message={reply} name={`Replying to ${name}`} />
      </button>
      <button
        type="button"
        className="om-composer__reply-close"
        onClick={() => onSetReplyData(null)}
        aria-label="Cancel reply"
        title="Cancel reply (Esc)"
      >
        <X size={16} />
      </button>
    </div>
  );
};

export default Reply;
