import React from "react";

// interface
import { MessagesTypes } from "../../../data/messages";
import { showErrorNotification } from "../../../helpers/notifications";
import { jumpToMessage } from "./jumpToMessage";

/** What a message is about when it has no text: "Photo", "2 files". */
export const messageSummary = (message: MessagesTypes) => {
  if (message.text) return message.text;
  const photos = message.image?.length || 0;
  const files = message.attachments?.length || 0;
  if (photos) return photos > 1 ? `${photos} photos` : "Photo";
  if (message.attachments?.every(file => file.type === "voice")) return "Voice message";
  return files > 1 ? `${files} files` : message.attachments?.[0]?.name || "Attachment";
};

/** Goes to the quoted message, or says why it can't. */
export const goToQuoted = (message: MessagesTypes) => {
  if (!jumpToMessage(message.mId)) showErrorNotification("That message is too far back to show here.");
};

/** Name, one line of text and the first photo: the same in a reply and in the message box. */
export const QuoteContent = ({ message, name }: { message: MessagesTypes; name: React.ReactNode }) => {
  const photo = message.image?.[0]?.downloadLink;
  return (
    <>
      {photo && <img className="om-quote__photo" src={photo} alt="" />}
      <span className="om-quote__body">
        <span className="om-quote__name">{name}</span>
        <span className="om-quote__text">{messageSummary(message)}</span>
      </span>
    </>
  );
};

/** The message being answered, quoted above the reply. Click it to go there. */
const RepliedMessage = ({ message, name }: { message: MessagesTypes; name: string }) => (
  <button
    type="button"
    className="om-quote"
    onClick={() => goToQuoted(message)}
    aria-label={`Go to the message from ${name}: ${messageSummary(message)}`}
  >
    <QuoteContent message={message} name={name} />
  </button>
);

export default RepliedMessage;
