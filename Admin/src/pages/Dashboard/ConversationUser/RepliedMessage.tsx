import React from "react";

// interface
import { MessagesTypes } from "../../../data/messages";

/** What a message is about when it has no text: "Photo", "2 files". */
export const messageSummary = (message: MessagesTypes) => {
  if (message.text) return message.text;
  const photos = message.image?.length || 0;
  const files = message.attachments?.length || 0;
  if (photos) return photos > 1 ? `${photos} photos` : "Photo";
  if (message.attachments?.every(file => file.type === "voice")) return "Voice message";
  return files > 1 ? `${files} files` : message.attachments?.[0]?.name || "Attachment";
};

/** The message being answered, quoted above the reply. */
const RepliedMessage = ({ message, name }: { message: MessagesTypes; name: string }) => (
  <div className="om-quote">
    <span className="om-quote__name">{name}</span>
    <span className="om-quote__text">{messageSummary(message)}</span>
  </div>
);

export default RepliedMessage;
