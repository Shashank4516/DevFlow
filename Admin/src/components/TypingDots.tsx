import React from "react";
import classnames from "classnames";

/**
 * Three dots that rise and brighten one after another, like a soft wave.
 * "bubble" is the chat's typing bubble; "inline" sits before "typing…" in the header and the inbox.
 */
const TypingDots = ({ variant = "inline", className }: { variant?: "bubble" | "inline"; className?: string }) => (
  <span className={classnames("om-dots", `om-dots--${variant}`, className)} aria-hidden="true">
    <i />
    <i />
    <i />
  </span>
);

export default TypingDots;
