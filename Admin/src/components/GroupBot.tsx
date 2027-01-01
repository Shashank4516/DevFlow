import React, { useEffect, useRef } from "react";
import classnames from "classnames";

/* ─── The family: 8 bodies × 4 pairs of eyes, in 8 colours ───────────────── */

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

/** `reach` is how far the face may turn before the eyes would leave the body; `y` is where it sits. */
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

/** Width and height of the left and right eye. */
const EYES: [number, number][][] = [
  [[5.8, 13], [5.8, 13]],
  [[8.8, 8.8], [8.8, 8.8]],
  [[9.4, 5.4], [9.4, 5.4]],
  [[10, 10], [6.6, 6.6]],
];

/** Ids count up, so neighbouring groups always differ; a look only repeats after 64 groups. */
const lookFor = (id: string | number) => {
  const text = String(id);
  const n = /^\d{1,15}$/.test(text)
    ? Number(text)
    : Array.from(text).reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 1000003, 7);
  const round = Math.floor(n / 8);
  // The colours live in _group-bot.scss.
  return { n, body: BODIES[n % 8], eyes: EYES[((n % 8) + round) % 4], color: (n + round * 3) % 8 };
};

/** Three more bots, one for each status: wide awake, asleep, and not to be bothered. */
export type BotMood = "active" | "away" | "busy";
const MOODS: Record<BotMood, { n: number; body: (typeof BODIES)[number]; eyes: [number, number][]; color: string }> = {
  active: { n: 1, body: BODIES[0], eyes: EYES[0], color: "active" },
  away: { n: 2, body: { ...BODIES[4], y: 2 }, eyes: [[9, 3.4], [9, 3.4]], color: "away" },
  busy: { n: 3, body: BODIES[5], eyes: [[9.6, 5], [9.6, 5]], color: "busy" },
};

/* ─── Looking around: one loop moves every bot on the page ─── */

type Bot = {
  svg: SVGSVGElement;
  head: SVGGElement;
  eyes: SVGGElement[];
  reach: number;
  faceY: number;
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

const place = (bot: Bot) => {
  const yaw = bot.x * 0.56 * bot.reach;
  const y = MID + bot.faceY + bot.y * 5.5 * bot.reach;
  // The eyes sit on a ball: as it turns, the far one slides to the edge and narrows.
  bot.eyes.forEach((eye, i) => {
    const angle = yaw + (i ? 0.45 : -0.45);
    eye.setAttribute("transform", `translate(${(MID + Math.sin(angle) * 15).toFixed(2)} ${y.toFixed(2)}) scale(${Math.cos(angle).toFixed(3)} 1)`);
  });
  bot.head.setAttribute("transform", `translate(${(bot.x * 1.2).toFixed(2)} ${(bot.y * 1.2).toFixed(2)})`);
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
  const leftRef = useRef<SVGGElement>(null);
  const rightRef = useRef<SVGGElement>(null);
  const { n, body, eyes, color } = mood ? MOODS[mood] : lookFor(id);

  useEffect(() => {
    if (!svgRef.current || !headRef.current || !leftRef.current || !rightRef.current) return undefined;
    const bot: Bot = {
      svg: svgRef.current,
      head: headRef.current,
      eyes: [leftRef.current, rightRef.current],
      reach: body.reach,
      faceY: body.y,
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
    <svg ref={svgRef} className={classnames("om-bot", `om-bot--${color}`, { "is-busy": isBusy })} viewBox="0 0 48 48" aria-hidden>
      <g ref={headRef}>
        <path className="om-bot__body" d={body.path} />
        <g className="om-bot__face">
          {eyes.map(([width, height], i) => (
            <g
              key={i ? "right" : "left"}
              ref={i ? rightRef : leftRef}
              transform={`translate(${MID + (i ? 6.52 : -6.52)} ${MID + body.y}) scale(0.9 1)`}
            >
              {/* A frown: both eyes slope down to the middle. */}
              <g transform={mood === "busy" ? `rotate(${i ? -22 : 22})` : undefined}>
                <rect
                  className="om-bot__eye"
                  style={{ animationDuration: `${4.2 + (n % 5) * 0.7}s`, animationDelay: `${-(n % 7) * 0.9}s` }}
                  x={-width / 2}
                  y={-height / 2}
                  width={width}
                  height={height}
                  rx={Math.min(width, height) / 2}
                />
              </g>
              <path className="om-bot__smile" d="M-4.3 2.2Q0 -5.2 4.3 2.2" />
            </g>
          ))}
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
