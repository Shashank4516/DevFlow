import React, { useState } from "react";
import classnames from "classnames";

import DotFace, { DOT_EYES } from "./DotFace";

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
          <DotFace open={DOT_EYES.tall} x={8} y={8} gap={2.7} radius={1.25} />
        </g>
      </g>
      <g className="om-seen-bot__lids">
        <DotFace open={DOT_EYES.flat} x={8} y={8} gap={2.7} radius={1.25} />
      </g>
    </svg>
  );
};

export default SeenBot;
