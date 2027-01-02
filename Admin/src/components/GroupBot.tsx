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

/** `reach` is how far the lights may move on the visor; `y` is where the visor sits, and `visor` its width. */
const BODIES: { path: string; reach: number; y: number; visor?: number }[] = [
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

/** And one for each kind of repository: the head of the board's bots, with lights that say what it is. */
export type RepoKind = "web" | "mobile" | "api" | "data" | "docs" | "tools" | "other";
const REPOS: Record<RepoKind, { lights: Lights; color: number }> = {
  /** Code brackets: < > */
  web: { lights: [".#..#.", "#....#", ".#..#."], color: 6 },
  /** Signal bars */
  mobile: { lights: ["....#", "..#.#", "#.#.#"], color: 1 },
  /** Two servers in a rack, each with its lamp */
  api: { lights: ["#.###", ".....", "#.###"], color: 0 },
  /** Columns of a table */
  data: { lights: ["#.#.#", "#.#.#", "#.#.#"], color: 7 },
  /** Lines of text */
  docs: { lights: ["#####", "####.", "##..."], color: 2 },
  /** A terminal's prompt: >_ */
  tools: { lights: ["#....", ".#...", "#..##"], color: 3 },
  other: { lights: LIGHTS.awake, color: 4 },
};
const lookForRepo = (kind: RepoKind) => ({
  body: { ...BODIES[0], reach: 0.5 },
  face: look(REPOS[kind].lights),
  color: REPOS[kind].color,
});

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
  /** Shows a kind of repository instead of a group. */
  repo?: RepoKind;
  /** Someone is typing in the group: its eyes go back and forth. */
  isBusy?: boolean;
}

/** A group's icon: a small bot with lights on its visor. It watches the pointer, blinks, and smiles when pointed at. */
const GroupBot = ({ id = 0, mood, repo, isBusy }: GroupBotProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const faceRef = useRef<SVGGElement>(null);
  const { body, face, color } = mood ? MOODS[mood] : repo ? lookForRepo(repo) : lookFor(id);
  // Shown small, so the visor and its lights are bigger.
  const isSmall = !!(mood || repo);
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
  }, [body.reach, mood]);

  const middle = MID + body.y - 1;
  const width = (body.visor ?? 34) + (isSmall && !body.visor ? 2 : 0);
  const height = isSmall ? 18 : 15;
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
        <g ref={faceRef}>
          <g className="om-bot__face">
            <DotFace {...face} x={MID} y={middle} gap={repo ? 4.8 : mood ? 5.2 : 4.5} radius={repo ? 2.2 : mood ? 2.6 : 2} />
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
