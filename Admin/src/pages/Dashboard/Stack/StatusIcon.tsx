import React from "react";
import classnames from "classnames";

import DotFace, { DOT_EYES, useBlink, type DotRows } from "../../../components/DotFace";

/** `blink` is what the face changes to, `lasts` for how long (seconds). */
const FACES: Record<string, { open: DotRows; blink: DotRows; lasts: number }> = {
  // Asleep; opens its eyes for a moment
  todo: { open: DOT_EYES.flat, blink: [".#.#.", ".#.#.", "....."], lasts: 0.45 },
  inprogress: { open: [".#.#.", ".#.#.", ".#.#."], blink: DOT_EYES.flat, lasts: 0.13 },
  review: { open: DOT_EYES.uneven, blink: [".....", "##.##"], lasts: 0.13 },
  // Smiles, and winks
  complete: { open: DOT_EYES.smile, blink: DOT_EYES.wink, lasts: 0.22 },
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
  const isBlinking = useBlink(lasts, isStill);
  return (
    <svg
      className={classnames("tm-status", `tm-status--${look}`, { "is-blinking": isBlinking })}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
    >
      <rect x="0.6" y="0.6" width="18.8" height="18.8" rx="5.8" />
      <DotFace open={open} blink={blink} x={10} y={10} gap={3.1} radius={1.45} />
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
