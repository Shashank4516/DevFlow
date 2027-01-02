import React from "react";
import classnames from "classnames";

/** A paper plane on its way up, with the fold down its middle left dark. */
const PLANE = [
  "......###",
  "....#####",
  "..####.##",
  "#####.##.",
  ".###.###.",
  "..#.###..",
  "...####..",
  "....##...",
  ".....#...",
];
const SIZE = PLANE.length;

const DOTS = PLANE.flatMap((dots, row) =>
  Array.from(dots).flatMap((dot, col) =>
    // `step` counts from the tail to the tip, for the wave that runs through the plane.
    dot === "#" ? [{ cx: col + 0.5, cy: row + 0.5, step: col + SIZE - 1 - row }] : []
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
    width={22}
    height={22}
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    aria-hidden
  >
    {DOTS.map(({ cx, cy, step }) => (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={0.43} style={{ "--step": step } as React.CSSProperties} />
    ))}
  </svg>
);

export default SendDots;
