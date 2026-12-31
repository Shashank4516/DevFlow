import React from "react";

/** The solid front sail: a right triangle with rounded corners. */
const FRONT =
  "M21 0H361A21 21 0 0 1 375.85 35.85L35.85 375.85A21 21 0 0 1 0 361V21A21 21 0 0 1 21 0Z";
/** The strip behind it, drawn with an outline. */
const MIDDLE = "M390 67H471A11 11 0 0 1 478.8 85.8L138.8 425.8A11 11 0 0 1 120 418V337Z";
/** The solid strip at the back. */
const BACK =
  "M496 114H581A21 21 0 0 1 595.85 149.85L255.85 489.85A21 21 0 0 1 220 475V390Z";

interface LogoProps {
  size?: number;
  className?: string;
  /** Read out by screen readers; leave empty where the name is already next to it. */
  title?: string;
}

/**
 * The DevFlow mark: black, white, black. The solid parts and the outline take the text colour
 * and the middle strip is filled with the opposite, so the colours swap in dark mode.
 */
const Logo = ({ size = 44, className, title }: LogoProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 -53 602 602"
    className={className}
    role={title ? "img" : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  >
    <path d={FRONT} fill="currentColor" />
    <path d={MIDDLE} fill="var(--df-logo-middle)" stroke="currentColor" strokeWidth={22} />
    <path d={BACK} fill="currentColor" />
  </svg>
);

export default Logo;
