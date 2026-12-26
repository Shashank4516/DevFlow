import React from "react";

import { ChatLastMessage, shortChatTime } from "./chatRow";
import checkRead from "../../../assets/images/omega/check-read.svg";

interface RowSideProps {
  lastMessage?: ChatLastMessage;
  unRead: number;
}

/** Right side of a chat row: time, then the unread count or a tick. Figma: Omega 228:1683. */
const RowSide = ({ lastMessage, unRead }: RowSideProps) => {
  const time = shortChatTime(lastMessage?.time);
  let status: React.ReactNode = null;
  if (unRead > 0) {
    status = <span className="ws-row__badge">{unRead > 99 ? "99+" : unRead}</span>;
  } else if (lastMessage?.fromMe) {
    // Seen: the design's double tick. Sent but not seen yet: the same tick, faded.
    status = (
      <img
        src={checkRead}
        alt={lastMessage.read ? "Seen" : "Sent"}
        title={lastMessage.read ? "Seen" : "Sent"}
        width={16}
        height={16}
        className={lastMessage.read ? "is-read" : "is-sent"}
      />
    );
  }
  return (
    <span className="ws-row__side">
      <span className="ws-row__time">{time}</span>
      <span className="ws-row__status">{status}</span>
    </span>
  );
};

export default RowSide;
