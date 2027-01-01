import React, { useEffect, useMemo, useState } from "react";
import classnames from "classnames";

/** What the lights on a bot's visor show, in rows: "#" is a lit dot, "." is a gap. */
export type Lights = string[];

export const LIGHTS = {
  awake: ["#..#", "#..#"],
  wide: ["##.##", "##.##"],
  /** Eyes half closed: nothing impresses it. */
  chill: ["##.##", ".#.#."],
  /** Closed eyes, and what a blink looks like. */
  closed: ["##.##"],
  wink: ["....#", "##..#"],
  /** One eye wide open, the other narrowed. */
  inspect: ["##...", "##.##"],
  angry: ["#...#", ".#.#."],
  smile: ["#...#", ".###."],
} satisfies Record<string, Lights>;

/** When the bots blink, in seconds: a random time between the two. */
const BLINK_EVERY = [2.2, 5.5];
/** The chance of a second blink right after. */
const BLINK_TWICE = 0.18;

/** Turns true for `lasts` seconds at random times. */
export const useBlink = (lasts = 0.13, isStill?: boolean) => {
  const [isBlinking, setIsBlinking] = useState(false);
  useEffect(() => {
    if (isStill || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let timer = 0;
    const [from, to] = BLINK_EVERY;
    const rest = (seconds: number) => {
      timer = window.setTimeout(() => {
        setIsBlinking(true);
        timer = window.setTimeout(() => {
          setIsBlinking(false);
          rest(Math.random() < BLINK_TWICE ? 0.16 : from + Math.random() * (to - from));
        }, lasts * 1000);
      }, seconds * 1000);
    };
    rest(Math.random() * to);
    return () => {
      window.clearTimeout(timer);
      setIsBlinking(false);
    };
  }, [lasts, isStill]);
  return isBlinking;
};

interface DotFaceProps {
  open: Lights;
  /** Shown while a parent has the class `is-blinking`. */
  blink?: Lights;
  /** Shown while the bot is pointed at (see _dot-face.scss). */
  hover?: Lights;
  /** The middle of the face. */
  x: number;
  y: number;
  /** From one dot to the next. */
  gap: number;
  radius: number;
}

/** The dots of every face it can make, in an svg. CSS decides which ones are lit. */
const DotFace = ({ open, blink = open, hover = open, x, y, gap, radius }: DotFaceProps) => {
  const dots = useMemo(() => {
    const found = new Map<string, { cx: number; cy: number; names: string[] }>();
    Object.entries({ "is-open": open, "is-blink": blink, "is-hover": hover }).forEach(([name, rows]) =>
      rows.forEach((row, r) =>
        Array.from(row).forEach((dot, c) => {
          if (dot !== "#") return;
          const cx = x + (c - (row.length - 1) / 2) * gap;
          const cy = y + (r - (rows.length - 1) / 2) * gap;
          // A dot that two faces share stays lit.
          const key = `${cx.toFixed(2)},${cy.toFixed(2)}`;
          const known = found.get(key);
          if (known) known.names.push(name);
          else found.set(key, { cx, cy, names: [name] });
        }),
      ),
    );
    return Array.from(found);
  }, [open, blink, hover, x, y, gap]);
  return (
    <>
      {dots.map(([key, { cx, cy, names }]) => (
        <circle key={key} className={classnames("om-dot", names)} cx={cx} cy={cy} r={radius} />
      ))}
    </>
  );
};

export default DotFace;
