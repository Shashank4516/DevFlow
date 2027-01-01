import React, { useEffect, useLayoutEffect, useRef } from "react";
import classnames from "classnames";
import { SCREEN, startBot, type BotStatus } from "./botMotion";

/** Each pair of eyes, drawn around 0,0. The second eye of Review squints. */
const EYES: Record<BotStatus, React.ReactNode[]> = {
  todo: Array(2).fill(<path className="tm-bot__line" d="M-1.5 0q1.5 1.3 3 0" />),
  inprogress: [], // Has a screen instead
  review: [<circle r="3.1" />, <rect x="-1.8" y="-0.85" width="3.6" height="1.7" rx="0.85" />],
  complete: Array(2).fill(<path className="tm-bot__line" d="M-1.6 0.9q1.6-3 3.2 0" />),
};

interface StatusIconProps {
  status: string;
  size?: number;
  /** The task was just moved here, so the bot drops in and reacts once. */
  hasLanded?: boolean;
  /** A card is held over the bot's column. */
  isExcited?: boolean;
  /** Share of the subtasks that are done, for the blocks on the In Progress bot's screen. */
  progress?: number | null;
  /** Does not move, for lists where the status is a detail. */
  isStill?: boolean;
}

/** Status as a small bot: asleep, working, inspecting or celebrating. See botMotion.ts for how it moves. */
export const StatusIcon = ({ status, size = 20, hasLanded, isExcited = false, progress = null, isStill }: StatusIconProps) => {
  const look = (status in EYES ? status : "todo") as BotStatus;
  const bodyRef = useRef<SVGGElement>(null);
  const leftRef = useRef<SVGGElement>(null);
  const rightRef = useRef<SVGGElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const snoreRef = useRef<SVGGElement>(null);
  const screenRef = useRef<SVGGElement>(null);
  const blocksRef = useRef<SVGGElement>(null);
  const botRef = useRef<ReturnType<typeof startBot> | null>(null);

  useLayoutEffect(() => {
    if (!bodyRef.current) return undefined;
    const bot = startBot(
      {
        body: bodyRef.current,
        eyes: leftRef.current && rightRef.current ? [leftRef.current, rightRef.current] : [],
        pupil: pupilRef.current,
        snore: snoreRef.current,
        screen: screenRef.current,
        blocks: Array.from(blocksRef.current?.querySelectorAll("rect") ?? []),
      },
      look,
      { hasLanded, isStill },
    );
    botRef.current = bot;
    return bot.stop;
  }, [look, hasLanded, isStill]);

  useLayoutEffect(() => botRef.current?.setProgress(progress), [progress, look, hasLanded, isStill]);
  useEffect(() => botRef.current?.excite(isExcited), [isExcited]);

  return (
    <svg
      className={classnames("tm-status tm-bot", `tm-status--${look}`)}
      width={size}
      height={size}
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <g ref={bodyRef}>
        <circle cx="10" cy="10" r="8.8" />
        {look === "inprogress" ? (
          <g ref={screenRef}>
            <rect
              className="tm-bot__screen"
              x={-SCREEN.width / 2}
              y={-SCREEN.height / 2}
              width={SCREEN.width}
              height={SCREEN.height}
              rx="0.65"
            />
            <g ref={blocksRef} className="tm-bot__blocks">
              {[0, 1, 2].map(n => (
                <rect key={n} x={-SCREEN.room / 2 + n * (SCREEN.block + SCREEN.gap)} rx="0.25" />
              ))}
            </g>
          </g>
        ) : (
          <g className="tm-bot__face">
            <g ref={leftRef}>
              {EYES[look][0]}
              {look === "review" && (
                <g ref={pupilRef}>
                  <circle className="tm-bot__pupil" r="1.15" />
                </g>
              )}
            </g>
            <g ref={rightRef}>{EYES[look][1]}</g>
          </g>
        )}
      </g>
      {look === "todo" && (
        <g ref={snoreRef}>
          <path className="tm-bot__z" d="M0 0h3.2l-3.2 3.8h3.2" />
        </g>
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
