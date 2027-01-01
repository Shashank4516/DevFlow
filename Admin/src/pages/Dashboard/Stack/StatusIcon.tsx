import React from "react";

/** One 5×5 dot picture per status; "#" is a lit dot. */
const SYMBOLS: Record<string, string[]> = {
  // An empty box, waiting to be ticked
  todo: ["#####", "#...#", "#...#", "#...#", "#####"],
  // An arrow, moving forward
  inprogress: ["..#..", "...#.", "#####", "...#.", "..#.."],
  // An eye, being looked at
  review: [".###.", "#...#", "#.#.#", "#...#", ".###."],
  // A tick
  complete: ["....#", "...##", "#.##.", "###..", ".#..."],
};

/** Status as a small dot-matrix symbol, like one cell of an LED display. */
export const StatusIcon = ({ status, size = 18 }: { status: string; size?: number }) => (
  <svg
    className={`tm-status tm-status--${status}`}
    width={size}
    height={size}
    viewBox="0 0 20 20"
    fill="currentColor"
    aria-hidden="true"
  >
    {(SYMBOLS[status] ?? SYMBOLS.todo).map((row, y) =>
      Array.from(row, (dot, x) => (
        <circle
          key={`${x}-${y}`}
          className={dot === "#" ? "tm-status__dot" : "tm-status__dot is-off"}
          cx={2 + x * 4}
          cy={2 + y * 4}
          r="1.45"
          style={{ animationDelay: `${x * 50}ms` }}
        />
      )),
    )}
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
