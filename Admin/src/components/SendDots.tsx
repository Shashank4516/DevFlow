import React, { useEffect, useState } from "react";
import classnames from "classnames";

/** A paper plane pointing right, with a slit from its tail almost to the tip. The styles tilt it upwards. */
const PLANE = [
  ".##......",
  ".####....",
  ".######..",
  "########.",
  ".......##",
  "########.",
  ".######..",
  ".####....",
  ".##......",
];
const SIZE = PLANE.length;

const DOTS = PLANE.flatMap((dots, row) =>
  Array.from(dots).flatMap((dot, col) =>
    dot === "#" ? [{ cx: col + 0.5, cy: row + 0.5, col }] : []
  )
);

interface SendDotsProps {
  /** The plane takes off when this turns true, and a wave keeps running through it until it is false again. */
  isSending?: boolean;
}

/** The icon of every send button: a paper plane in dots (see _send-dots.scss). */
const SendDots = ({ isSending }: SendDotsProps) => {
  // Kept apart from `isSending`, which can be over before the plane is back.
  const [isLaunched, setIsLaunched] = useState(false);
  useEffect(() => {
    if (isSending) setIsLaunched(true);
  }, [isSending]);

  return (
    <svg
      className={classnames("om-send-dots", { "is-sending": isSending, "is-launched": isLaunched })}
      width={18}
      height={18}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      aria-hidden
      onAnimationEnd={event => {
        if (event.animationName === "om-send-launch") setIsLaunched(false);
      }}
    >
      <g className="om-send-dots__plane">
        {DOTS.map(({ cx, cy, col }) => (
          // The wave runs through the plane column by column.
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.43} style={{ "--step": col } as React.CSSProperties} />
        ))}
      </g>
    </svg>
  );
};

export default SendDots;
