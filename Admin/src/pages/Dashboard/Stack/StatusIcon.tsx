import React from "react";

// Share of the circle that is filled. To Do is an empty ring, Complete a tick.
const FILL: Record<string, number> = { todo: 0, inprogress: 0.5, review: 0.75, complete: 1 };
const PIE_RADIUS = 2;
const PIE_LENGTH = 2 * Math.PI * PIE_RADIUS;

/** Status as a circle that fills up as the task moves across the board. */
export const StatusIcon = ({ status, size = 14 }: { status: string; size?: number }) => {
  const fill = FILL[status] ?? 0;
  return (
    <svg
      className={`tm-status tm-status--${status}`}
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      {fill === 1 ? (
        <>
          <circle cx="7" cy="7" r="6.75" fill="currentColor" />
          <path
            className="tm-status__tick"
            d="M4.3 7.2l1.9 1.9 3.6-3.9"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.5" />
          {fill > 0 && (
            <circle
              cx="7"
              cy="7"
              r={PIE_RADIUS}
              stroke="currentColor"
              strokeWidth={PIE_RADIUS * 2}
              strokeDasharray={`${PIE_LENGTH * fill} ${PIE_LENGTH}`}
              transform="rotate(-90 7 7)"
            />
          )}
        </>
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
