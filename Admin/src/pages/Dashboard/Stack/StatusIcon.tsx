import React from "react";
import classnames from "classnames";

/** The eyes say what the task is doing. How each face moves is in _stack.scss. */
const FACES: Record<string, React.ReactNode> = {
  // Asleep until someone starts
  todo: <path className="tm-bot__line" d="M5.4 10.9q1.3 1.1 2.6 0M12 10.9q1.3 1.1 2.6 0" />,
  // Busy, reading along
  inprogress: (
    <g className="tm-bot__blink">
      <rect x="6" y="7.2" width="2.5" height="5.4" rx="1.25" />
      <rect x="11.5" y="7.2" width="2.5" height="5.4" rx="1.25" />
    </g>
  ),
  // One eye wide open, the other squinting
  review: (
    <>
      <g className="tm-bot__lens">
        <circle cx="7" cy="9.8" r="3.2" />
        <circle className="tm-bot__pupil" cx="7" cy="9.8" r="1.2" />
      </g>
      <rect x="12" y="9" width="3.6" height="1.7" rx="0.85" />
    </>
  ),
  // Smiling
  complete: <path className="tm-bot__line" d="M4.9 10.8q1.6-3.2 3.2 0M11.9 10.8q1.6-3.2 3.2 0" />,
};

/** Where the sparks fly, in degrees from straight up. */
const SPARKS = [-75, -38, 0, 38, 75];

interface StatusIconProps {
  status: string;
  size?: number;
  /** Any number. Bots with different ones do not move in step. */
  seed?: number;
  /** The task was just moved here, so the bot reacts once. */
  hasLanded?: boolean;
  /** Does not move, for lists where the status is a detail. */
  isStill?: boolean;
}

/** Status as a small bot: asleep, working, inspecting or celebrating. */
export const StatusIcon = ({ status, size = 20, seed = 0, hasLanded, isStill }: StatusIconProps) => {
  const look = FACES[status] ? status : "todo";
  return (
    <svg
      className={classnames("tm-status tm-bot", `tm-status--${look}`, { "has-landed": hasLanded, "is-still": isStill })}
      style={{ "--bot-delay": `${-((seed * 0.83) % 4).toFixed(2)}s` } as React.CSSProperties}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      {look === "complete" && (
        <g className="tm-bot__sparks">
          {SPARKS.map(turn => (
            <g key={turn} transform={`rotate(${turn} 10 10)`}>
              <circle cx="10" cy="1.5" r="1.1" />
            </g>
          ))}
        </g>
      )}
      <g className="tm-bot__react">
        <g className="tm-bot__body">
          <circle cx="10" cy="10" r="8.8" />
          <g className="tm-bot__face">{FACES[look]}</g>
        </g>
      </g>
      {look === "todo" && <path className="tm-bot__z" d="M16.2 1.2h3.2l-3.2 3.8h3.2" />}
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
