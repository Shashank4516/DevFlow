import React, { useState } from "react";
import classnames from "classnames";

interface SeenBotProps {
  isSeen: boolean;
  /** Height in px. It is wider than it is tall. */
  size?: number;
  /** "Sent" or "Seen", when it is not already written next to the bot. */
  label?: string;
}

/** A hand seen from the front: the knuckles, and three fingers curled over the blanket's edge. */
const Hand = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 9.2)`}>
    <rect width="6.6" height="3.4" rx="1.7" />
    {[0, 2.4, 4.8].map((left) => (
      <rect key={left} x={left} y="1" width="1.8" height="4.6" rx="0.9" />
    ))}
  </g>
);

/**
 * A sent message's receipt: a bot holding the dark page up to its face like a blanket.
 * It sleeps until the message is seen, then its eyes come up from behind the edge and read it.
 */
const SeenBot = ({ isSeen, size = 20, label }: SeenBotProps) => {
  // It only wakes up in front of you, not for messages that were seen before.
  const [wasAsleep] = useState(!isSeen);
  return (
    <svg
      className={classnames("om-seen-bot", { "is-awake": isSeen, "just-woke": isSeen && wasAsleep })}
      width={(size * 26) / 16}
      height={size}
      viewBox="0 0 26 16"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {/* The mask: an inner svg cuts off everything below its bottom, the blanket's edge. */}
      <svg className="om-seen-bot__mask" width="26" height="11.4" viewBox="0 0 26 11.4">
        <g className="om-seen-bot__gaze">
          <g className="om-seen-bot__eyes">
            <rect x="7.9" y="3.6" width="4.2" height="11" rx="2.1" />
            <rect x="13.9" y="3.6" width="4.2" height="11" rx="2.1" />
          </g>
        </g>
        <path className="om-seen-bot__lids" d="M8 8q2 1.8 4 0M14 8q2 1.8 4 0" />
      </svg>
      <g className="om-seen-bot__hands">
        <Hand x={0} />
        <Hand x={19.4} />
      </g>
    </svg>
  );
};

export default SeenBot;
