import React from "react";
import classnames from "classnames";

/** An arrow up, in lights: "#" is lit. */
const ARROW = ["..#..", ".###.", "#.#.#", "..#..", "..#.."];

interface SendDotsProps {
  /** The dots keep running upwards while the message is on its way. */
  isSending?: boolean;
}

/** The icon of every send button: a small board of dots with an arrow lit up on it (see _send-dots.scss). */
const SendDots = ({ isSending }: SendDotsProps) => (
  <svg className={classnames("om-send-dots", { "is-sending": isSending })} width={20} height={20} viewBox="0 0 5 5" aria-hidden>
    {ARROW.map((dots, row) => (
      <g key={row}>
        {Array.from(dots).map((dot, col) => (
          <circle key={col} className={dot === "#" ? "is-lit" : undefined} cx={col + 0.5} cy={row + 0.5} r={0.4} />
        ))}
      </g>
    ))}
  </svg>
);

export default SendDots;
