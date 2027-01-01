import React, { useEffect, useMemo, useState } from "react";
import classnames from "classnames";

/* ─── Faces, made only of dots ───────────────────────────────── */

type Dot = { x: number; y: number; r: number; tone?: "sparkle" | "cheek" };
export type Face = Dot[];

type Eye = "big" | "small" | "closed" | "happy";
type Mouth = "smile" | "oh" | "cat";

export interface FaceParts {
  /** One kind for both eyes, or left and right. */
  eyes: Eye | [Eye, Eye];
  mouth: Mouth;
  hasCheeks?: boolean;
  /** Small dots above the eyes that slope down to the middle. */
  isGrumpy?: boolean;
  /** For bots of about 20px: fewer details, drawn bigger. */
  isSmall?: boolean;
}

const MOUTHS: Record<Mouth, [x: number, y: number][]> = {
  smile: [[-1, 0], [0, 0.5], [1, 0]],
  oh: [[0, 0.3]],
  cat: [[-1.5, 0], [-0.75, 0.6], [0, 0], [0.75, 0.6], [1.5, 0]],
};

/** Places a face around 0,0, for a body that is 48 wide. Big eyes, set low and wide, make it cute. */
export const makeFace = ({ eyes, mouth, hasCheeks, isGrumpy, isSmall }: FaceParts): Face => {
  const size = isSmall
    ? { eye: 5, eyeX: 8.8, eyeY: -1.5, sparkle: 1.9, line: 2, lineGap: 3.6, mouthY: 7.5 }
    : { eye: 4.4, eyeX: 8.6, eyeY: -1.5, sparkle: 1.5, line: 1.4, lineGap: 2.6, mouthY: 6 };
  const face: Face = [];
  const [left, right] = Array.isArray(eyes) ? eyes : [eyes, eyes];
  [left, right].forEach((eye, i) => {
    const side = i ? 1 : -1;
    const x = side * size.eyeX;
    if (eye === "big" || eye === "small") {
      const r = eye === "big" ? size.eye : size.eye * 0.62;
      face.push({ x, y: size.eyeY, r });
      face.push({ x: x + r * 0.34, y: size.eyeY - r * 0.36, r: size.sparkle * (r / size.eye), tone: "sparkle" });
    } else {
      // Three dots in a curve: down for a closed eye, up for a happy one.
      const bend = eye === "closed" ? 1.5 : -2.4;
      [-1, 0, 1].forEach(step =>
        face.push({ x: x + step * size.lineGap, y: size.eyeY + (step ? 0 : bend) + (bend < 0 ? 1 : 0), r: size.line }),
      );
    }
    if (isGrumpy) {
      [-1, 0, 1].forEach(step =>
        face.push({
          x: x + step * size.lineGap,
          y: size.eyeY - size.eye - 2.6 - step * side * 1.5,
          r: size.line * 0.9,
        }),
      );
    }
    if (hasCheeks && !isSmall) face.push({ x: side * 13, y: 5.2, r: 2.3, tone: "cheek" });
  });
  const mouthSize = mouth === "oh" ? size.line * 1.35 : size.line * 0.95;
  MOUTHS[mouth].forEach(([x, y]) =>
    face.push({ x: x * size.lineGap, y: size.mouthY + y * size.lineGap, r: mouthSize }),
  );
  return face;
};

/* ─── Blinking ───────────────────────────────────────────────── */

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
  open: Face;
  /** Shown while a parent has the class `is-blinking`. */
  blink?: Face;
  /** Shown while the bot is pointed at (see _dot-face.scss). */
  hover?: Face;
  /** The middle of the face. */
  x: number;
  y: number;
  /** 1 for a body that is 48 wide. */
  scale?: number;
}

/** The dots of every face it can make, in an svg. CSS decides which ones show. */
const DotFace = ({ open, blink = open, hover = open, x, y, scale = 1 }: DotFaceProps) => {
  const dots = useMemo(() => {
    const found = new Map<string, Dot & { names: string[] }>();
    Object.entries({ "is-open": open, "is-blink": blink, "is-hover": hover }).forEach(([name, face]) =>
      face.forEach(dot => {
        // A dot that two faces share stays where it is.
        const key = [dot.x, dot.y, dot.r].map(value => value.toFixed(2)).join();
        const known = found.get(key);
        if (known) known.names.push(name);
        else found.set(key, { ...dot, names: [name] });
      }),
    );
    return Array.from(found);
  }, [open, blink, hover]);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {dots.map(([key, dot]) => (
        <circle
          key={key}
          className={classnames("om-dot", dot.names, dot.tone && `is-${dot.tone}`)}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
        />
      ))}
    </g>
  );
};

export default DotFace;
