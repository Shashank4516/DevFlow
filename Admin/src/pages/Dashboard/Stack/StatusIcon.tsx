import React, { useEffect, useLayoutEffect, useRef } from "react";
import classnames from "classnames";
import { startBot, type BotStatus } from "./botMotion";

/** Each pair of eyes, drawn around 0,0. The second eye of Review squints. */
const EYES: Record<BotStatus, React.ReactNode[]> = {
  todo: Array(2).fill(<path className="tm-bot__line" d="M-1.5 0q1.5 1.3 3 0" />),
  inprogress: Array(2).fill(<rect x="-54.5" y="-77" width="109" height="154" rx="6" />),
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
  /** Does not move, for lists where the status is a detail. */
  isStill?: boolean;
}

/** Status as a small bot: asleep, working, inspecting or celebrating. See botMotion.ts for how it moves. */
export const StatusIcon = ({ status, size = 20, hasLanded, isExcited = false, isStill }: StatusIconProps) => {
  const look = (status in EYES ? status : "todo") as BotStatus;
  const bodyRef = useRef<SVGGElement>(null);
  const leftRef = useRef<SVGGElement>(null);
  const rightRef = useRef<SVGGElement>(null);
  const pupilRef = useRef<SVGGElement>(null);
  const snoreRef = useRef<SVGGElement>(null);
  const botRef = useRef<ReturnType<typeof startBot> | null>(null);

  useLayoutEffect(() => {
    if (!bodyRef.current || !leftRef.current || !rightRef.current) return undefined;
    const bot = startBot(
      {
        body: bodyRef.current,
        eyes: [leftRef.current, rightRef.current],
        pupil: pupilRef.current,
        snore: snoreRef.current,
      },
      look,
      { hasLanded, isStill },
    );
    botRef.current = bot;
    return bot.stop;
  }, [look, hasLanded, isStill]);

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
        {look === "inprogress" ? (
          // Drawn in Figma at 459 × 471; its eyes are the two blocks on the screen.
          <g transform="translate(1.42 1.2) scale(0.03737)">
            <ellipse cx="229.5" cy="235.5" rx="229.5" ry="235.5" />
            <rect className="tm-bot__screen" x="51" y="118" width="348" height="189" rx="17" />
            <g className="tm-bot__blocks">
              <g transform="translate(126.5 212)">
                <g ref={leftRef}>{EYES[look][0]}</g>
              </g>
              <g transform="translate(258.5 212)">
                <g ref={rightRef}>{EYES[look][1]}</g>
              </g>
            </g>
          </g>
        ) : (
          <>
            <circle cx="10" cy="10" r="8.8" />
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
          </>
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
