import React, { useEffect, useState } from "react";

import SeenBot from "../../../components/SeenBot";
import { formateDate } from "../../../utils";

const MINUTE = 60_000;

/** "Seen 2 min ago". Without a time (older messages) just "Seen". */
const seenText = (readAt: string | null | undefined, now: number) => {
  const at = readAt ? new Date(readAt).getTime() : NaN;
  if (Number.isNaN(at)) return "Seen";
  const minutes = Math.floor((now - at) / MINUTE);
  if (minutes < 1) return "Seen just now";
  if (minutes < 60) return `Seen ${minutes} min ago`;
  if (minutes < 24 * 60) return `Seen ${Math.floor(minutes / 60)}h ago`;
  return `Seen ${formateDate(readAt as string, "MMM d")}`;
};

/** Under my newest message in a direct chat: whether, and when, it was seen. */
const SeenStatus = ({ isSeen, readAt }: { isSeen: boolean; readAt?: string | null }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isSeen || !readAt) return undefined;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE / 4);
    return () => window.clearInterval(timer);
  }, [isSeen, readAt]);

  return (
    <div className="om-msg__status" title={isSeen && readAt ? formateDate(readAt, "MMM d, h:mm a") : undefined}>
      <SeenBot isSeen={isSeen} />
      {isSeen ? seenText(readAt, now) : "Sent"}
    </div>
  );
};

export default SeenStatus;
