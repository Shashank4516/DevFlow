import React, { useEffect, useRef } from "react";
import classnames from "classnames";

import DotFace, { makeFace, useBlink, type Face, type FaceParts } from "./DotFace";

/* ─── The family: 8 bodies × 4 dotted faces, in 8 colours ────────────────── */

const MID = 24;
type Radius = (angle: number) => number;

/** Draws an outline from its radius at each angle (0 is up), as one smooth closed path. */
const outline = (radius: Radius) => {
  const steps = 180;
  const points = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return `${(MID + radius(a) * Math.sin(a)).toFixed(2)} ${(MID - radius(a) * Math.cos(a)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
};

/** A polygon with soft corners; a higher `sharpness` gives straighter sides. */
const polygon = (sides: number, size: number, sharpness: number, turn = 0): Radius => a => {
  let sum = 0;
  for (let i = 0; i < sides; i += 1) {
    sum += Math.max(0, Math.cos(a - turn - ((i + 0.5) / sides) * Math.PI * 2)) ** sharpness;
  }
  return size / sum ** (1 / sharpness);
};
/** A square with round sides. */
const squircle = (size: number, squareness: number): Radius => a =>
  size / (Math.abs(Math.sin(a)) ** squareness + Math.abs(Math.cos(a)) ** squareness) ** (1 / squareness);
const petals = (count: number, size: number, depth: number, turn = 0): Radius => a =>
  size + depth * Math.cos(count * (a - turn));

/** `reach` is how far the face may move before the eyes would leave the body; `y` is where it sits. */
const BODIES: { path: string; reach: number; y: number }[] = [
  { path: outline(squircle(20, 3.6)), reach: 1, y: -1 },
  { path: outline(petals(8, 20.2, 1.7)), reach: 0.95, y: 0 },
  { path: outline(() => 21), reach: 1, y: -1 },
  { path: outline(polygon(3, 17, 2.6)), reach: 0.7, y: 2.5 },
  { path: outline(petals(4, 19.3, 2.9, Math.PI / 4)), reach: 0.85, y: 0 },
  { path: outline(polygon(6, 20.4, 11)), reach: 0.95, y: 0 },
  { path: outline(petals(5, 19.6, 2.4)), reach: 0.8, y: 0.5 },
  { path: outline(() => 21), reach: 1, y: -1 },
];

type Look = { open: Face; blink: Face; hover: Face };
const HAPPY = makeFace({ eyes: "happy", mouth: "smile", hasCheeks: true });
const look = (eyes: FaceParts["eyes"], mouth: FaceParts["mouth"]): Look => ({
  open: makeFace({ eyes, mouth, hasCheeks: true }),
  blink: makeFace({ eyes: "closed", mouth, hasCheeks: true }),
  hover: HAPPY,
});
const FACES = [look("big", "smile"), look("big", "cat"), look("big", "oh"), look(["big", "happy"], "smile")];

/** Ids count up, so neighbouring groups always differ; a look only repeats after 64 groups. */
const lookFor = (id: string | number) => {
  const text = String(id);
  const n = /^\d{1,15}$/.test(text)
    ? Number(text)
    : Array.from(text).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 1000003, 7);
  const round = Math.floor(n / 8);
  // The colours live in _group-bot.scss.
  return { body: BODIES[n % 8], face: FACES[((n % 8) + round) % 4], color: (n + round * 3) % 8 };
};

/** Three more bots, one for each status: wide awake, asleep, and not to be bothered. */
export type BotMood = "active" | "away" | "busy";
const AWAKE = makeFace({ eyes: "big", mouth: "smile", isSmall: true });
const ASLEEP = makeFace({ eyes: "closed", mouth: "oh", isSmall: true });
const GRUMPY = makeFace({ eyes: "small", mouth: "oh", isGrumpy: true, isSmall: true });
const MOODS: Record<BotMood, { body: (typeof BODIES)[number]; face: Look; color: string }> = {
  active: {
    body: BODIES[0],
    face: {
      open: AWAKE,
      blink: makeFace({ eyes: "closed", mouth: "smile", isSmall: true }),
      hover: makeFace({ eyes: "happy", mouth: "smile", isSmall: true }),
    },
    color: "active",
  },
  away: { body: BODIES[4], face: { open: ASLEEP, blink: ASLEEP, hover: AWAKE }, color: "away" },
  busy: {
    body: BODIES[5],
    face: {
      open: GRUMPY,
      blink: makeFace({ eyes: "closed", mouth: "oh", isGrumpy: true, isSmall: true }),
      hover: GRUMPY,
    },
    color: "busy",
  },
};

/* ─── Looking around: one loop moves every bot on the page ─── */

type Bot = {
  svg: SVGSVGElement;
  head: SVGGElement;
  face: SVGGElement;
  reach: number;
  x: number;
  y: number;
  toX: number;
  toY: number;
};

const bots = new Set<Bot>();
let pointer: { x: number; y: number } | null = null;
let pointerMoved = false;
let lastMove = 0;
let frame = 0;
let lastFrame = 0;
let idleTimer = 0;

const place = ({ head, face, reach, x, y }: Bot) => {
  head.setAttribute("transform", `translate(${(x * 1.2).toFixed(2)} ${(y * 1.2).toFixed(2)})`);
  face.setAttribute("transform", `translate(${(x * 4 * reach).toFixed(2)} ${(y * 4 * reach).toFixed(2)})`);
};

const aim = () => {
  if (!pointer) return;
  const { x, y } = pointer;
  bots.forEach(bot => {
    const box = bot.svg.getBoundingClientRect();
    if (!box.width) return;
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    // Eases to straight ahead as the pointer comes close.
    const pull = distance ? Math.min(1, distance / 90) / distance : 0;
    bot.toX = dx * pull;
    bot.toY = dy * pull;
  });
};

const tick = (now: number) => {
  frame = 0;
  const ease = 1 - Math.exp(-Math.min(now - lastFrame, 50) / 85);
  lastFrame = now;
  if (pointerMoved) {
    pointerMoved = false;
    aim();
  }
  let moving = false;
  bots.forEach(bot => {
    const dx = bot.toX - bot.x;
    const dy = bot.toY - bot.y;
    if (Math.abs(dx) + Math.abs(dy) < 0.004) return;
    bot.x += dx * ease;
    bot.y += dy * ease;
    place(bot);
    moving = true;
  });
  if (moving) frame = requestAnimationFrame(tick);
};
const wake = () => {
  if (frame) return;
  lastFrame = performance.now();
  frame = requestAnimationFrame(tick);
};

const onPointerMove = (event: PointerEvent) => {
  pointer = { x: event.clientX, y: event.clientY };
  pointerMoved = true;
  lastMove = performance.now();
  wake();
};
/** With the pointer resting (or on a phone, where there is none), one bot at a time glances about. */
const glance = () => {
  if (document.hidden || performance.now() - lastMove < 3500) return;
  const all = Array.from(bots);
  const bot = all[Math.floor(Math.random() * all.length)];
  if (!bot) return;
  const away = Math.random() < 0.6;
  bot.toX = away ? Math.random() * 1.8 - 0.9 : 0;
  bot.toY = away ? Math.random() * 1.2 - 0.6 : 0;
  wake();
};

const join = (bot: Bot) => {
  if (!bots.size) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    idleTimer = window.setInterval(glance, 1300);
  }
  bots.add(bot);
  return () => {
    bots.delete(bot);
    if (bots.size) return;
    window.removeEventListener("pointermove", onPointerMove);
    window.clearInterval(idleTimer);
    cancelAnimationFrame(frame);
    frame = 0;
  };
};

/* ─── The bot ──────────────────────────────────────────────── */

interface GroupBotProps {
  /** The group's id. It decides the look, so a group has the same bot everywhere. */
  id?: string | number;
  /** Shows a status instead of a group. */
  mood?: BotMood;
  /** Someone is typing in the group: its eyes go back and forth. */
  isBusy?: boolean;
}

/** A group's icon: a small bot that watches the pointer, blinks, and smiles when pointed at. */
const GroupBot = ({ id = 0, mood, isBusy }: GroupBotProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const { body, face, color } = mood ? MOODS[mood] : lookFor(id);
  const isBlinking = useBlink(0.13, mood === "away");

  useEffect(() => {
    if (!svgRef.current || !headRef.current || !faceRef.current) return undefined;
    const bot: Bot = {
      svg: svgRef.current,
      head: headRef.current,
      face: faceRef.current,
      reach: body.reach,
      x: 0,
      y: 0,
      toX: 0,
      toY: 0,
    };
    place(bot);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    if (mood === "away") return undefined; // Asleep, so it does not look around.
    return join(bot);
  }, [body, mood]);

  return (
    <svg
      ref={svgRef}
      className={classnames("om-bot", `om-bot--${color}`, { "is-busy": isBusy, "is-blinking": isBlinking })}
      viewBox="0 0 48 48"
      aria-hidden
    >
      <g ref={headRef}>
        <path className="om-bot__body" d={body.path} />
        <g ref={faceRef}>
          <g className="om-bot__face">
            <DotFace {...face} x={MID} y={MID + body.y} />
          </g>
        </g>
      </g>
      {mood === "away" && (
        <g className="om-bot__zzz">
          <path d="M42 8h6l-6 7h6" />
          <path d="M52 -2h5l-5 6h5" />
        </g>
      )}
    </svg>
  );
};

export default GroupBot;
