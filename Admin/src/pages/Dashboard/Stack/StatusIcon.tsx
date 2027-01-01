import React from "react";
import classnames from "classnames";

import DotFace, { makeFace, useBlink, type Face } from "../../../components/DotFace";

/** `blink` is what the face changes to, `lasts` for how long (seconds). */
const FACES: Record<string, { open: Face; blink: Face; lasts: number }> = {
  // Asleep; opens one eye for a moment
  todo: {
    open: makeFace({ eyes: "closed", mouth: "oh", isSmall: true }),
    blink: makeFace({ eyes: ["closed", "big"], mouth: "oh", isSmall: true }),
    lasts: 0.45,
  },
  inprogress: {
    open: makeFace({ eyes: "big", mouth: "smile", isSmall: true }),
    blink: makeFace({ eyes: "closed", mouth: "smile", isSmall: true }),
    lasts: 0.13,
  },
  // Looks closely, with one eye bigger
  review: {
    open: makeFace({ eyes: ["big", "small"], mouth: "oh", isSmall: true }),
    blink: makeFace({ eyes: "closed", mouth: "oh", isSmall: true }),
    lasts: 0.13,
  },
  // Beams, and winks
  complete: {
    open: makeFace({ eyes: "happy", mouth: "smile", isSmall: true }),
    blink: makeFace({ eyes: ["big", "happy"], mouth: "smile", isSmall: true }),
    lasts: 0.35,
  },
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
      <DotFace open={open} blink={blink} x={10} y={9.4} scale={0.44} />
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
