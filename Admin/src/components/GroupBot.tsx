import React, { useEffect, useRef } from "react";
import classnames from "classnames";

import DotFace, { LIGHTS, useBlink, type Lights } from "./DotFace";

/* ─── The family: 8 bodies × 4 visors, in 8 colours ──────────────────────── */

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
/** Like petals, but flat on top: teeth. */
const cog = (count: number, size: number, depth: number): Radius => a => size + depth * Math.tanh(3 * Math.cos(count * a));

/** `reach` is how far the lights may move on the visor; `y` is where the visor sits, and `visor` its width. */
type Body = { path: string; reach: number; y: number; visor?: number; visorHeight?: number; details?: string };
const BODIES: Body[] = [
  { path: outline(squircle(20, 3.6)), reach: 1, y: -1 },
  { path: outline(petals(8, 20.2, 1.7)), reach: 0.95, y: 0 },
  { path: outline(() => 21), reach: 1, y: -1 },
  { path: outline(polygon(3, 17, 2.6)), reach: 0.7, y: 4, visor: 31 },
  { path: outline(petals(4, 19.3, 2.9, Math.PI / 4)), reach: 0.6, y: 0, visor: 28 },
  { path: outline(polygon(6, 20.4, 11)), reach: 0.95, y: 0 },
  { path: outline(petals(5, 19.6, 2.4)), reach: 0.8, y: 0.5 },
  { path: outline(() => 21), reach: 1, y: -1 },
];

type Look = { open: Lights; blink: Lights; hover: Lights };
const look = (open: Lights): Look => ({ open, blink: LIGHTS.closed, hover: LIGHTS.smile });
const FACES = [look(LIGHTS.awake), look(LIGHTS.chill), look(LIGHTS.wide), look(LIGHTS.wink)];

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
const MOODS: Record<BotMood, { body: (typeof BODIES)[number]; face: Look; color: string }> = {
  active: { body: BODIES[0], face: look(LIGHTS.awake), color: "active" },
  away: { body: BODIES[4], face: { ...look(LIGHTS.closed), hover: LIGHTS.awake }, color: "away" },
  busy: { body: BODIES[5], face: { ...look(LIGHTS.angry), hover: LIGHTS.angry }, color: "busy" },
};

/** And one for each kind of repository, in the shape of what it is. `details` are drawn in the visor's black. */
export type RepoKind = "web" | "mobile" | "api" | "data" | "docs" | "tools" | "other";
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}` +
  `h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const REPOS: Record<RepoKind, { body: Body; color: number }> = {
  // A laptop
  web: { body: { path: box(5, 5, 38, 30, 7) + box(0, 37.5, 48, 6.5, 3.2), reach: 0.8, y: -3, visorHeight: 19 }, color: 6 },
  // A phone, with its home bar
  mobile: {
    body: { path: box(8, 1, 32, 46, 9), reach: 0.3, y: -1.5, visor: 26, visorHeight: 26, details: box(18.5, 40, 11, 2.8, 1.4) },
    color: 1,
  },
  // Two servers in a rack, the lower one with its lights and a slot
  api: {
    body: {
      path: box(4, 3, 40, 26, 7) + box(4, 31.5, 40, 13.5, 5.5),
      reach: 0.9,
      y: -7,
      details: box(10, 36.2, 4, 4, 2) + box(16.5, 36.2, 4, 4, 2) + box(27, 36.7, 11, 3, 1.5),
    },
    color: 0,
  },
  // A database
  data: {
    body: {
      path: "M5 11C5 6 13.5 3 24 3s19 3 19 8v26c0 5-8.5 8-19 8S5 42 5 37z",
      reach: 0.9,
      y: 5,
      details: "M6.5 12.6C9.5 15.8 16 17.3 24 17.3s14.5-1.5 17.5-4.7v-2.4c-3 3.2-9.5 4.7-17.5 4.7S9.5 13.4 6.5 10.2z",
    },
    color: 7,
  },
  // A book, with the edges of its pages
  docs: {
    body: { path: box(6, 2, 36, 44, 7), reach: 0.5, y: -3, visor: 29, visorHeight: 18, details: box(12, 37.2, 30, 2.8, 1.4) },
    color: 2,
  },
  // A cogwheel
  tools: { body: { path: outline(cog(8, 20.2, 2.8)), reach: 0.8, y: 1, visor: 31 }, color: 3 },
  // GitHub's cat
  other: {
    body: {
      path:
        "M7 5.5c0-2 2-2.8 3.6-1.7L17 8.4c2.2-.6 4.5-.9 7-.9s4.800.3 7 .9l6.4-4.6C39 2.7 41 3.5 41 5.5V15" +
        "c2 3 3 6.5 3 10.5C44 38 36 45 24 45S4 38 4 25.5C4 21.5 5 18 7 15z",
      reach: 0.9,
      y: 3.5,
    },
    color: 4,
  },
};
const lookForRepo = (kind: RepoKind, id: string | number) => ({ ...REPOS[kind], face: lookFor(id).face });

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
  face.setAttribute("transform", `translate(${(x * 4 * reach).toFixed(2)} ${(y * 1.8 * reach).toFixed(2)})`);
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
  /** Shows a repository of this kind instead of a group; the id picks its face. */
  repo?: RepoKind;
  /** Someone is typing in the group: its eyes go back and forth. */
  isBusy?: boolean;
}

/** A group's icon: a small bot with lights on its visor. It watches the pointer, blinks, and smiles when pointed at. */
const GroupBot = ({ id = 0, mood, repo, isBusy }: GroupBotProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const { body, face, color } = mood ? MOODS[mood] : repo ? lookForRepo(repo, id) : lookFor(id);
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

  const middle = MID + body.y - 1;
  // Status bots are shown small, so their visor is bigger.
  const width = (body.visor ?? 34) + (mood && !body.visor ? 2 : 0);
  const height = body.visorHeight ?? (mood ? 18 : 15);
  return (
    <svg
      ref={svgRef}
      className={classnames("om-bot", `om-bot--${color}`, { "is-busy": isBusy, "is-blinking": isBlinking })}
      viewBox="0 0 48 48"
      aria-hidden
    >
      <g ref={headRef}>
        <path className="om-bot__body" d={body.path} />
        <rect
          className="om-bot__visor"
          x={MID - width / 2}
          y={middle - height / 2}
          width={width}
          height={height}
          rx={7.5}
        />
        {body.details && <path className="om-bot__visor" d={body.details} />}
        <g ref={faceRef}>
          <g className="om-bot__face">
            <DotFace {...face} x={MID} y={middle} gap={mood ? 5.2 : 4.5} radius={mood ? 2.6 : 2} />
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
