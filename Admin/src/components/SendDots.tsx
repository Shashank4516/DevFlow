import React from "react";
import classnames from "classnames";

/** A paper plane pointing right, with a slit from its tail almost to the tip. */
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
  /** A wave keeps running from tail to tip while the message is on its way. */
  isSending?: boolean;
}

/** The icon of every send button: a paper plane in dots (see _send-dots.scss). */
const SendDots = ({ isSending }: SendDotsProps) => (
  <svg
    className={classnames("om-send-dots", { "is-sending": isSending })}
    width={18}
    height={18}
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    aria-hidden
  >
    {DOTS.map(({ cx, cy, col }) => (
      // The wave runs through the plane column by column.
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.43} style={{ "--step": col } as React.CSSProperties} />
    ))}
  </svg>
);

export default SendDots;
