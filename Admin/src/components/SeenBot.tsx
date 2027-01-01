import React, { useState } from "react";
import classnames from "classnames";

import DotFace, { type Face } from "./DotFace";

/** Two round eyes, looking up at the message. */
const OPEN: Face = [4.1, 11.9].flatMap(x => [
  { x, y: 8, r: 3.3 },
  { x: x + 0.5, y: 7, r: 1.5, tone: "sparkle" as const },
]);
const CLOSED: Face = [4.1, 11.9].flatMap(x =>
  [-1, 0, 1].map(step => ({ x: x + step * 2.1, y: step ? 7.6 : 8.6, r: 1 })),
);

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
          <DotFace open={OPEN} x={0} y={0} />
        </g>
      </g>
      <g className="om-seen-bot__lids">
        <DotFace open={CLOSED} x={0} y={0} />
      </g>
    </svg>
  );
};

export default SeenBot;
