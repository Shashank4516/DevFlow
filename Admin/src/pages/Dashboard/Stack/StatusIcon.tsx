import React, { useEffect, useState } from "react";
import classnames from "classnames";

/** When the bots blink, in seconds. [from, to] means a random time between the two. */
const BLINK = {
  every: [2.2, 5.5],
  twice: 0.18, // chance of a second blink right after
};

/** Faces made of dots, like the logo. `blink` is what the face changes to, `lasts` for how long (seconds). */
const FACES: Record<string, { open: string[]; blink: string[]; lasts: number }> = {
  // Asleep; opens its eyes for a moment
  todo: { open: [".....", "##.##", "....."], blink: [".#.#.", ".#.#.", "....."], lasts: 0.45 },
  inprogress: { open: [".#.#.", ".#.#.", ".#.#."], blink: [".....", "##.##", "....."], lasts: 0.13 },
  // One eye wide open, the other squinting
  review: { open: ["##...", "##.##"], blink: [".....", "##.##"], lasts: 0.13 },
  // Smiles, and winks
  complete: { open: [".#.#.", ".....", "#...#", ".###."], blink: [".#...", ".....", "#...#", ".###."], lasts: 0.22 },
};

const GAP = 3.1;

/** Turns true for a moment at random times. */
const useBlink = (lasts: number, isStill?: boolean) => {
  const [isBlinking, setIsBlinking] = useState(false);
  useEffect(() => {
    if (isStill || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let timer = 0;
    const [from, to] = BLINK.every;
    const rest = (seconds: number) => {
      timer = window.setTimeout(() => {
        setIsBlinking(true);
        timer = window.setTimeout(() => {
          setIsBlinking(false);
          rest(Math.random() < BLINK.twice ? 0.16 : from + Math.random() * (to - from));
        }, lasts * 1000);
      }, seconds * 1000);
    };
    rest(Math.random() * to);
    return () => window.clearTimeout(timer);
  }, [lasts, isStill]);
  return isBlinking;
};

interface StatusIconProps {
  status: string;
  size?: number;
  /** Does not blink, for lists where the status is a detail. */
  isStill?: boolean;
}

/** Status as a small bot with a dotted face: asleep, working, inspecting or happy. */
export const StatusIcon = ({ status, size = 20, isStill }: StatusIconProps) => {
  const look = FACES[status] ? status : "todo";
  const { open, blink, lasts } = FACES[look];
  const face = useBlink(lasts, isStill) ? blink : open;
  return (
    <svg
      className={`tm-status tm-status--${look}`}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="0.6" y="0.6" width="18.8" height="18.8" rx="5.8" />
      {open.map((row, y) =>
        Array.from(row, (dot, x) =>
          dot === "#" || blink[y][x] === "#" ? (
            <circle
              key={`${x}-${y}`}
              className={classnames("tm-status__dot", { "is-off": face[y][x] !== "#" })}
              cx={10 + (x - 2) * GAP}
              cy={10 + (y - (open.length - 1) / 2) * GAP}
              r="1.45"
            />
          ) : null,
        ),
      )}
    </svg>
  );
};

/** Checklist progress as a small ring. */
export const ProgressRing = ({ done, total }: { done: number; total: number }) => (
  <svg className="tm-ring" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
    <circle cx="6" cy="6" r="4.75" />
    <circle
      className="tm-ring__value"
      cx="6"
      cy="6"
      r="4.75"
      pathLength={1}
      strokeDasharray={`${Math.min(1, done / total)} 1`}
      transform="rotate(-90 6 6)"
    />
  </svg>
);
