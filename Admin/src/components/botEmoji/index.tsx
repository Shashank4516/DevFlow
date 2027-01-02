import React from "react";
import classnames from "classnames";

import DotFace, { useBlink } from "../DotFace";
import { BOT_EMOJI, type BotEmoji as Emoji, type Shape } from "./collection";

const byChar = new Map(BOT_EMOJI.map(emoji => [emoji.char, emoji]));

const shapes = (list: Shape[]) => list.map(({ d, fill }, i) => <path key={i} d={d} fill={fill} />);

/** One of our emoji as a drawing: it blinks now and then, or only when pointed at if it `isStill`. */
export const BotEmoji = ({ emoji, isStill }: { emoji: Emoji; isStill?: boolean }) => {
  const isBlinking = useBlink(0.35, isStill);
  return (
    <svg className={classnames("om-emoji-bot", { "is-blinking": isBlinking })} viewBox="-1 -3 50 54" aria-hidden>
      {shapes(emoji.back)}
      <DotFace
        open={emoji.lights}
        blink={emoji.blink}
        hover={emoji.blink}
        x={emoji.x}
        y={emoji.y}
        gap={emoji.gap}
        radius={emoji.gap * 0.46}
      />
      {shapes(emoji.front)}
    </svg>
  );
};

/** The bots of a message that is nothing but one to three of them, which are shown large. */
export const onlyBots = (text: string): Emoji[] | null => {
  const chars = Array.from(text.replace(/\s/g, ""));
  if (!chars.length || chars.length > 3) return null;
  const found = chars.map(char => byChar.get(char));
  return found.every((emoji): emoji is Emoji => !!emoji) ? found : null;
};

/** Large, lively bots, for a message with nothing else in it. */
export const LargeBots = ({ bots }: { bots: Emoji[] }) => (
  <span className="om-emoji-large">
    {bots.map((emoji, i) => (
      <span key={i} role="img" aria-label={emoji.name} title={emoji.name}>
        <BotEmoji emoji={emoji} />
      </span>
    ))}
  </span>
);
