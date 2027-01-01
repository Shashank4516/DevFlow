import React from "react";

/** Eight dots in a ring, clockwise from just right of the top, so that half of them is the right half. */
const DOTS = Array.from({ length: 8 }, (_, i) => {
  const angle = ((i + 0.5) / 8) * Math.PI * 2;
  return { x: +(8 + 6.3 * Math.sin(angle)).toFixed(2), y: +(8 - 6.3 * Math.cos(angle)).toFixed(2) };
});

/** How many dots are lit. */
const LIT: Record<string, number> = { todo: 0, inprogress: 4, review: 6, complete: 8 };

/** Status as a ring of dots that lights up as the task moves across the board, then a tick. */
export const StatusIcon = ({ status, size = 16 }: { status: string; size?: number }) => {
  const lit = LIT[status] ?? 0;
  return (
    <svg
      className={`tm-status tm-status--${status}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
    >
      {DOTS.map(({ x, y }, i) => (
        <circle
          key={i}
          className={lit && i >= lit ? "tm-status__dot is-off" : "tm-status__dot"}
          cx={x}
          cy={y}
          r="1.45"
          style={{ animationDelay: `${i * 45}ms` }}
        />
      ))}
      {lit === 8 ? (
        <path
          d="M5.3 8.2l1.9 1.9 3.5-3.9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        lit > 0 && <circle cx="8" cy="8" r="2.1" />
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
