import React from "react";

/** Twelve dots in a ring, clockwise from the top, like the hours on a clock. */
const DOTS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2;
  return { x: +(10 + 8.6 * Math.sin(angle)).toFixed(2), y: +(10 - 8.6 * Math.cos(angle)).toFixed(2) };
});

/** What fills the middle of the ring: nothing, half, three quarters, then all of it. */
const FILL: Record<string, string> = {
  inprogress: "M10 4.6a5.4 5.4 0 0 1 0 10.8z",
  review: "M10 10V4.6A5.4 5.4 0 1 1 4.6 10z",
  complete: "M10 4.6a5.4 5.4 0 1 1 0 10.8a5.4 5.4 0 1 1 0-10.8z",
};

/** Status as a dotted ring whose middle fills up as the task moves across the board. */
export const StatusIcon = ({ status, size = 18 }: { status: string; size?: number }) => (
  <svg
    className={`tm-status tm-status--${status}`}
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
  >
    {DOTS.map(({ x, y }, i) => (
      <circle
        key={i}
        className="tm-status__dot"
        cx={x}
        cy={y}
        r="1.15"
        style={{ animationDelay: `${i * 30}ms` }}
      />
    ))}
    {FILL[status] && <path d={FILL[status]} />}
    {status === "complete" && <path className="tm-status__tick" d="M7.6 10.2l1.7 1.7 3.1-3.5" />}
  </svg>
);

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
