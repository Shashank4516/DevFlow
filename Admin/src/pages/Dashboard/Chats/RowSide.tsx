import React from "react";

import { ChatLastMessage, shortChatTime } from "./chatRow";
import pinnedIcon from "../../../assets/images/wordsnap/pinned.svg";
import doubleCheck from "../../../assets/images/wordsnap/double-check.svg";
import singleCheck from "../../../assets/images/wordsnap/check.svg";

interface RowSideProps {
  lastMessage?: ChatLastMessage;
  unRead: number;
  pinned?: boolean;
}

/** Right side of a chat row: time (with a pin when pinned), then unread count or ticks. */
const RowSide = ({ lastMessage, unRead, pinned }: RowSideProps) => {
  const time = shortChatTime(lastMessage?.time);
  let status: React.ReactNode = null;
  if (unRead > 0) {
    status = <span className="ws-row__badge">{unRead > 99 ? "99+" : unRead}</span>;
  } else if (lastMessage?.fromMe) {
    status = lastMessage.read ? (
      <img src={doubleCheck} alt="Seen" width={24} height={24} />
    ) : (
      <img src={singleCheck} alt="Sent" width={24} height={24} />
    );
  }
  return (
    <span className="ws-row__side">
      <span className="ws-row__time">
        {pinned && <img src={pinnedIcon} alt="" width={16} height={16} />}
        {time}
      </span>
      <span className="ws-row__status">{status}</span>
    </span>
  );
};

export default RowSide;
