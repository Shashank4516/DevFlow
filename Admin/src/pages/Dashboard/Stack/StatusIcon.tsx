import React from "react";
import classnames from "classnames";

import DotFace, { LIGHTS, useBlink, type Lights } from "../../../components/DotFace";

/** `blink` is what the face changes to, `lasts` for how long (seconds). */
const FACES: Record<string, { open: Lights; blink: Lights; lasts: number }> = {
  // Asleep, its lights dimmed; opens one eye for a moment
  todo: { open: LIGHTS.closed, blink: LIGHTS.wink, lasts: 0.45 },
  inprogress: { open: LIGHTS.awake, blink: LIGHTS.closed, lasts: 0.13 },
  review: { open: LIGHTS.inspect, blink: LIGHTS.closed, lasts: 0.13 },
  // Smiles, and winks
  complete: { open: LIGHTS.smile, blink: LIGHTS.wink, lasts: 0.35 },
};

interface StatusIconProps {
  status: string;
  size?: number;
  /** Does not blink, for lists where the status is a detail. */
  isStill?: boolean;
}

/** Status as a small bot with lights on its visor: asleep, working, inspecting or happy. */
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
      <rect className="tm-status__visor" x="2.4" y="5.6" width="15.2" height="8.2" rx="3.6" />
      <DotFace open={open} blink={blink} x={10} y={9.7} gap={2.3} radius={1.15} />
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
