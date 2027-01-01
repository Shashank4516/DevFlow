import React from "react";

/** Dots on a 5 × 5 grid without its corners, so they make a circle. Drawn like the logo. */
const GRID = 5;
const MID = 2;
const RADIUS = 0.39;
const CELLS = Array.from({ length: GRID * GRID }, (_, i) => ({ x: i % GRID, y: Math.floor(i / GRID) })).filter(
  ({ x, y }) => Math.abs(x - MID) + Math.abs(y - MID) < 4,
);

/** Which dots are lit. The rest stay faint, except in To Do, where the middle is empty. */
const LIT: Record<string, (x: number, y: number) => boolean> = {
  todo: (x, y) => Math.abs(x - MID) === 2 || Math.abs(y - MID) === 2,
  inprogress: x => x >= MID,
  review: (x, y) => x >= MID || y > MID,
  complete: () => true,
};

const dots = (cells: typeof CELLS) =>
  cells
    .map(({ x, y }) => `M${x + 0.5 - RADIUS} ${y + 0.5}a${RADIUS} ${RADIUS} 0 1 0 ${2 * RADIUS} 0a${RADIUS} ${RADIUS} 0 1 0 ${-2 * RADIUS} 0`)
    .join("");

const PATHS = Object.fromEntries(
  Object.entries(LIT).map(([status, isLit]) => [
    status,
    {
      lit: dots(CELLS.filter(({ x, y }) => isLit(x, y))),
      faint: status === "todo" ? "" : dots(CELLS.filter(({ x, y }) => !isLit(x, y))),
    },
  ]),
);

/** Status as a circle of dots that fills up as the task moves across the board. */
export const StatusIcon = ({ status, size = 16 }: { status: string; size?: number }) => {
  const { lit, faint } = PATHS[status] ?? PATHS.todo;
  return (
    <svg
      className={`tm-status tm-status--${status}`}
      width={size}
      height={size}
      viewBox="0 0 5 5"
      fill="currentColor"
      aria-hidden="true"
    >
      {faint && <path d={faint} opacity="0.28" />}
      <path d={lit} />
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
