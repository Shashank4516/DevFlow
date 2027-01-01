import React from "react";

/** Dots along the front sail's top edge. The whole mark is 9 dots wide, so 36px gives 4px a dot. */
const SAIL = 7;
const FRONT_RADIUS = 0.43;
const BACK_RADIUS = 0.3;

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** The front sail in large dots, a gap of one diagonal, then the back sail as two smaller ones. */
const DOTS = (() => {
  const dots: string[] = [];
  for (let row = 0; row < SAIL + 1; row++) {
    for (let col = 0; col < SAIL + 2; col++) {
      const diagonal = row + col;
      if (diagonal < SAIL) dots.push(circle(col + 0.5, row + 0.5, FRONT_RADIUS));
      else if (diagonal > SAIL && diagonal <= SAIL + 2 && col >= 2 && row >= 1)
        dots.push(circle(col + 0.5, row + 0.5, BACK_RADIUS));
    }
  }
  return dots.join("");
})();

interface LogoProps {
  size?: number;
  className?: string;
  /** Read out by screen readers; leave empty where the name is already next to it. */
  title?: string;
}

/** The DevFlow mark in dots. It takes the text colour: black on light, white on dark. */
const Logo = ({ size = 36, className, title }: LogoProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 -0.5 9 9"
    className={className}
    role={title ? "img" : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  >
    <path d={DOTS} fill="currentColor" />
  </svg>
);

export default Logo;
