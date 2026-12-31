import React from "react";

/** The solid front sail: a right triangle with rounded corners. */
const FRONT =
  "M21 0H361A21 21 0 0 1 375.85 35.85L35.85 375.85A21 21 0 0 1 0 361V21A21 21 0 0 1 21 0Z";
/** The part of the back sail that shows behind it, drawn with an outline. */
const BACK = "M390 67H471A11 11 0 0 1 478.8 85.8L138.8 425.8A11 11 0 0 1 120 418V337Z";

interface LogoProps {
  size?: number;
  className?: string;
  /** Read out by screen readers; leave empty where the name is already next to it. */
  title?: string;
}

/**
 * The DevFlow mark, one black part and one white part. The front sail and the outline take the
 * text colour and the back sail is filled with the opposite, so the two swap in dark mode.
 */
const Logo = ({ size = 36, className, title }: LogoProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 -27 492 492"
    className={className}
    role={title ? "img" : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  >
    <path d={BACK} fill="var(--df-logo-back)" stroke="currentColor" strokeWidth={20} />
    <path d={FRONT} fill="currentColor" />
  </svg>
);

export default Logo;
