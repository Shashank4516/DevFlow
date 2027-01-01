import React, { useState } from "react";
import classnames from "classnames";

interface SeenBotProps {
  isSeen: boolean;
  size?: number;
  /** "Sent" or "Seen", when it is not already written next to the bot. */
  label?: string;
}

/**
 * A sent message's receipt: a bot hidden in the dark of the page, so only its eyes show.
 * They are closed until the message is seen, then they open and read it.
 */
const SeenBot = ({ isSeen, size = 16, label }: SeenBotProps) => {
  // It only wakes up in front of you, not for messages that were seen before.
  const [wasAsleep] = useState(!isSeen);
  return (
    <svg
      className={classnames("om-seen-bot", { "is-awake": isSeen, "just-woke": isSeen && wasAsleep })}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <g className="om-seen-bot__gaze">
        <g className="om-seen-bot__eyes">
          <rect x="2.2" y="4.6" width="4" height="6.8" rx="2" />
          <rect x="9.8" y="4.6" width="4" height="6.8" rx="2" />
        </g>
      </g>
      <path className="om-seen-bot__lids" d="M1.9 8q2.3 2 4.6 0M9.5 8q2.3 2 4.6 0" />
    </svg>
  );
};

export default SeenBot;
