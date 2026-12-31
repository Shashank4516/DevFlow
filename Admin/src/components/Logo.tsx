import React, { useId } from "react";

/** One sail of the mark: a right triangle with rounded corners. */
const SAIL =
  "M21 0H361A21 21 0 0 1 375.85 35.85L35.85 375.85A21 21 0 0 1 0 361V21A21 21 0 0 1 21 0Z";

interface LogoProps {
  size?: number;
  className?: string;
  /** Read out by screen readers; leave empty where the name is already next to it. */
  title?: string;
}

/**
 * The DevFlow mark. The front sail takes the text colour, so it is black on light and white on dark.
 * On dark, --df-logo-cut also trims a gap around it so the two sails stay apart.
 */
const Logo = ({ size = 36, className, title }: LogoProps) => {
  const maskId = `df-logo-${useId().replace(/:/g, "")}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 -27 492 492"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="-27" width="492" height="492">
        <rect y="-27" width="492" height="492" fill="#fff" />
        <path d={SAIL} strokeWidth={44} style={{ fill: "var(--df-logo-cut)", stroke: "var(--df-logo-cut)" }} />
      </mask>
      <g mask={`url(#${maskId})`}>
        <path d={SAIL} transform="translate(110 57)" fill="var(--df-logo-back)" />
      </g>
      <path d={SAIL} fill="currentColor" />
    </svg>
  );
};

export default Logo;
