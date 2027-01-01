import React, { useState } from "react";
import classnames from "classnames";

interface SeenBotProps {
  isSeen: boolean;
  /** Height in px. The blanket is a little wider than it is tall. */
  size?: number;
  /** "Sent" or "Seen", when it is not already written next to the bot. */
  label?: string;
}

/**
 * A sent message's receipt: a bot wrapped up in a black blanket, with only its eyes showing.
 * It sleeps until the message is seen, then peeks out and reads it.
 */
const SeenBot = ({ isSeen, size = 18, label }: SeenBotProps) => {
  // It only wakes up in front of you, not for messages that were seen before.
  const [wasAsleep] = useState(!isSeen);
  return (
    <svg
      className={classnames("om-seen-bot", { "is-awake": isSeen, "just-woke": isSeen && wasAsleep })}
      width={(size * 20) / 16}
      height={size}
      viewBox="0 0 20 16"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <g className="om-seen-bot__body">
        <path
          className="om-seen-bot__blanket"
          d="M2.4 15.2C1 15.2.7 14 1 12.5 2 5.8 4.9.9 10 .9s8 4.9 9 11.6c.3 1.5 0 2.7-1.4 2.7Z"
        />
        <path className="om-seen-bot__fold" d="M15 10.6C13.2 12.7 10 14.1 6 14.9" />
        <rect className="om-seen-bot__opening" x="4" y="3.9" width="12" height="7" rx="3.5" />
        <g className="om-seen-bot__gaze">
          <g className="om-seen-bot__eyes">
            <rect x="6.1" y="5.3" width="2.8" height="4.2" rx="1.4" />
            <rect x="11.1" y="5.3" width="2.8" height="4.2" rx="1.4" />
          </g>
        </g>
        <path className="om-seen-bot__lids" d="M5.9 7.4q1.5 1.3 3 0M11.1 7.4q1.5 1.3 3 0" />
      </g>
    </svg>
  );
};

export default SeenBot;
