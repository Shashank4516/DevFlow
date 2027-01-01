import React, { useState } from "react";
import classnames from "classnames";

interface SeenBotProps {
  isSeen: boolean;
  size?: number;
  /** "Sent" or "Seen", when it is not already written next to the bot. */
  label?: string;
}

/** A sent message's receipt: a small bot that sleeps until the message is seen, then wakes up and smiles. */
const SeenBot = ({ isSeen, size = 16, label }: SeenBotProps) => {
  // It only jumps when it wakes up in front of you, not for messages that were seen before.
  const [wasAsleep] = useState(!isSeen);
  return (
    <svg
      className={classnames("om-seen-bot", { "is-awake": isSeen, "just-woke": isSeen && wasAsleep })}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <rect className="om-seen-bot__head" x="0.8" y="0.8" width="14.4" height="14.4" rx="5.4" />
      <g className="om-seen-bot__eyes">
        <rect x="3.9" y="4.2" width="2.2" height="4" rx="1.1" />
        <rect x="9.9" y="4.2" width="2.2" height="4" rx="1.1" />
      </g>
      <path className="om-seen-bot__lids" d="M3.5 7.2q1.5 1.3 3 0M9.5 7.2q1.5 1.3 3 0" />
      <path className="om-seen-bot__smile" d="M5.7 10.5q2.3 2 4.6 0" />
    </svg>
  );
};

export default SeenBot;
