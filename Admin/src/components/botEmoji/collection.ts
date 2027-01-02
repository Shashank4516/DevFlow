/**
 * DevFlow's emoji: each one is a bot, standing in for an ordinary emoji character. Messages hold
 * the ordinary character, so they stay readable everywhere. The font that shows the bots in
 * running text and text boxes is made from this file: after a change, run
 * `node scripts/bot-emoji-font/build.mjs` (see there).
 */
import { outline, petals, polygon, squircle } from "../botShapes";

export type Shape = { d: string; fill: string };

export type BotEmoji = {
  char: string;
  name: string;
  /** Drawn first to last, in a 48 × 48 box. The lights go between `back` and `front`. */
  back: Shape[];
  /** Rows of lights: "#" is a lit dot. */
  lights: string[];
  /** What the lights change to for a moment. */
  blink: string[];
  /** The middle of the lights, and the distance from one to the next. */
  x: number;
  y: number;
  gap: number;
  front: Shape[];
};

const MINT = "#4fe0b5";
const PURPLE = "#a77bff";
const YELLOW = "#ffd84d";
const PINK = "#ff6bb0";
const WHITE = "#ededed";
const RED = "#ff6259";
const BLUE = "#4d9fff";
const ORANGE = "#ff9838";
const GREEN = "#3ecf6e";
const TEAR = "#6cc4ff";
const GREY = "#8a8a8a";
const BLACK = "#0a0a0a";

/* ─── Parts ────────────────────────────────────────────────── */

const n = (value: number) => value.toFixed(2);
const circle = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}A${r} ${r} 0 1 1 ${n(x + r)} ${n(y)}A${r} ${r} 0 1 1 ${n(x - r)} ${n(y)}Z`;
/** A line with round ends. */
const bar = (x1: number, y1: number, x2: number, y2: number, width: number) => {
  const r = width / 2;
  const length = Math.hypot(x2 - x1, y2 - y1);
  const dx = (-(y2 - y1) / length) * r;
  const dy = ((x2 - x1) / length) * r;
  return `M${n(x1 + dx)} ${n(y1 + dy)}A${r} ${r} 0 0 1 ${n(x1 - dx)} ${n(y1 - dy)}L${n(x2 - dx)} ${n(y2 - dy)}A${r} ${r} 0 0 1 ${n(x2 + dx)} ${n(y2 + dy)}Z`;
};
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${n(x + r)} ${n(y)}L${n(x + w - r)} ${n(y)}A${r} ${r} 0 0 1 ${n(x + w)} ${n(y + r)}L${n(x + w)} ${n(y + h - r)}A${r} ${r} 0 0 1 ${n(x + w - r)} ${n(y + h)}L${n(x + r)} ${n(y + h)}A${r} ${r} 0 0 1 ${n(x)} ${n(y + h - r)}L${n(x)} ${n(y + r)}A${r} ${r} 0 0 1 ${n(x + r)} ${n(y)}Z`;
const heart = (x: number, y: number, s: number) =>
  `M${n(x)} ${n(y + s)}C${n(x - s * 1.5)} ${n(y)} ${n(x - s * 1.15)} ${n(y - s)} ${n(x - s * 0.55)} ${n(y - s)}C${n(x - s * 0.2)} ${n(y - s)} ${n(x)} ${n(y - s * 0.7)} ${n(x)} ${n(y - s * 0.45)}C${n(x)} ${n(y - s * 0.7)} ${n(x + s * 0.2)} ${n(y - s)} ${n(x + s * 0.55)} ${n(y - s)}C${n(x + s * 1.15)} ${n(y - s)} ${n(x + s * 1.5)} ${n(y)} ${n(x)} ${n(y + s)}Z`;
const star = (x: number, y: number, r: number) =>
  `M${Array.from({ length: 10 }, (_, i) => {
    const size = i % 2 ? r * 0.48 : r;
    const a = (i / 10) * Math.PI * 2;
    return `${n(x + size * Math.sin(a))} ${n(y - size * Math.cos(a))}`;
  }).join("L")}Z`;
const drop = (x: number, y: number, s: number) =>
  `M${n(x)} ${n(y - s * 1.5)}C${n(x + s * 0.5)} ${n(y - s * 0.6)} ${n(x + s)} ${n(y - s * 0.2)} ${n(x + s)} ${n(y + s * 0.3)}A${s} ${s} 0 0 1 ${n(x - s)} ${n(y + s * 0.3)}C${n(x - s)} ${n(y - s * 0.2)} ${n(x - s * 0.5)} ${n(y - s * 0.6)} ${n(x)} ${n(y - s * 1.5)}Z`;
const zed = (x: number, y: number, s: number, width: number) => [
  bar(x, y, x + s, y, width),
  bar(x + s, y, x, y + s, width),
  bar(x, y + s, x + s, y + s, width),
];
const all = (fill: string, ...paths: string[]): Shape[] => paths.map(d => ({ d, fill }));

const confetti = (spots: [number, number, string][]) =>
  spots.map(([x, y, fill], i) => ({ d: i % 2 ? circle(x, y, 2) : bar(x - 1.4, y - 1, x + 1.4, y + 1, 2.8), fill }));

/* ─── Faces, in lights ─────────────────────────────────────── */

const EYES = [".#...#.", ".#...#."];
const SHUT = [".......", "###.###"];
const face = (eyes: string[], ...mouth: string[]) => [...eyes, ".......", ...mouth];
const SMILE = ["#.....#", ".#####."];
const OH = ["..###..", "..###.."];
const FROWN = ["..###..", ".#...#."];

type Options = {
  blink?: string[];
  /** In place of the usual round square. */
  body?: string;
  /** The black visor: its middle and its size. */
  visor?: [x: number, y: number, width: number, height: number];
  gap?: number;
  back?: Shape[];
  front?: Shape[];
};

const HEAD = outline(squircle(20, 3.6));
const ROUND = outline(() => 20.5);
const CLOUD = outline(petals(8, 19.8, 1.6));

const bot = (
  char: string,
  name: string,
  color: string,
  lights: string[],
  { blink, body = HEAD, visor = [24, 24, 34, 24], gap = 3.9, back = [], front = [] }: Options = {}
): BotEmoji => {
  const [x, y, w, h] = visor;
  return {
    char,
    name,
    back: [...back, { d: body, fill: color }, { d: box(x - w / 2, y - h / 2, w, h, Math.min(8.5, h / 2)), fill: BLACK }],
    lights,
    // Most of them close their eyes; signs switch off and on.
    blink: blink ?? (lights.length === 5 && lights[2] === "......." ? [...SHUT, ...lights.slice(2)] : []),
    x,
    y,
    gap,
    front,
  };
};

/** A fist with its thumb up (1) or down (-1), at the bottom right. */
const thumb = (way: 1 | -1, color: string) => {
  const y = way === 1 ? 36 : 34;
  return [
    ...all(BLACK, box(28, y - 8, 20, 16, 7.5), bar(34.5, y, 37, y - way * 12, 10.5)),
    ...all(color, box(30, y - 6, 16, 12, 5.5), bar(34.5, y, 37, y - way * 12, 6.5)),
    ...all(BLACK, bar(41, y - 2, 46, y - 2, 1.1), bar(41, y + 2, 46, y + 2, 1.1)),
  ];
};

/* ─── The collection ───────────────────────────────────────── */

export const MOODS: BotEmoji[] = [
  bot("😀", "Happy", MINT, face(EYES, ...SMILE)),
  bot("😂", "Laughing", YELLOW, [".#...#.", "#.#.#.#", ".......", "#######", ".#####."], {
    blink: [".......", "###.###", ".......", "#######", ".#####."],
    front: all(TEAR, drop(5.5, 27, 4), drop(42.5, 27, 4)),
  }),
  bot("😍", "In love", PINK, [".......", ".......", ".......", ...SMILE], {
    blink: [".......", ".......", ".......", "#######", ".#####."],
    front: all(RED, heart(16, 19, 5), heart(32, 19, 5)),
  }),
  bot("🤩", "Starstruck", PURPLE, [".......", ".......", ".......", "#######", ".#####."], {
    blink: [".......", ".......", ".......", ...SMILE],
    front: all(YELLOW, star(16, 19, 6), star(32, 19, 6)),
  }),
  bot("😉", "Wink", BLUE, face([".#.....", ".#..###"], ".#...#.", "..###.."), {
    blink: face(EYES, ".#...#.", "..###.."),
  }),
  bot("😎", "Cool", ORANGE, [".......", ".......", ".......", "....##.", ".####.."], {
    blink: [".......", ".......", ".......", ".#...#.", "..###.."],
    front: [
      ...all(WHITE, bar(8, 16.5, 40, 16.5, 3), "M9 16L23 16L22 21C21 26 12 26 11 21Z", "M25 16L39 16L37 21C36 26 27 26 26 21Z"),
      ...all(GREY, bar(13.5, 22, 17, 18.5, 1.6), bar(29.5, 22, 33, 18.5, 1.6)),
    ],
  }),
  bot("😇", "Angel", WHITE, face(EYES, ".#...#.", "..###.."), {
    body: outline(squircle(18, 3.6), 24, 28),
    visor: [24, 28, 31, 22],
    gap: 3.6,
    // A ring: the second outline runs the other way round, which cuts it out.
    back: all(
      YELLOW,
      "M10 3.5A14 4.5 0 1 1 38 3.5A14 4.5 0 1 1 10 3.5ZM14 3.5A10 1.9 0 1 0 34 3.5A10 1.9 0 1 0 14 3.5Z"
    ),
  }),
  bot("😈", "Mischief", PURPLE, ["#.....#", ".#...#.", ".......", ...SMILE], {
    body: outline(squircle(18.5, 3.6), 24, 27),
    visor: [24, 27, 32, 22],
    gap: 3.7,
    back: all(PURPLE, "M7 20C3 14 4 6 8 2C9 8 13 11 19 12Z", "M41 20C45 14 44 6 40 2C39 8 35 11 29 12Z"),
  }),
  bot("🥳", "Party", PINK, face(EYES, "#######", ".#####."), {
    body: outline(squircle(17.5, 3.6), 24, 29),
    visor: [24, 29, 30, 21],
    gap: 3.5,
    front: [
      ...all(YELLOW, "M14.5 14.5L24 -3L33.5 14.5C28 17.5 20 17.5 14.5 14.5Z"),
      ...all(BLUE, bar(20, 9, 27, 12.5, 2.6), bar(22.5, 3.5, 25.5, 5, 2.2)),
      ...all(WHITE, circle(24, -2, 3)),
      ...confetti([
        [5, 9, MINT],
        [42, 7, PURPLE],
        [44, 17, YELLOW],
        [3, 19, ORANGE],
      ]),
    ],
  }),
  bot("🤔", "Thinking", YELLOW, face(["....##.", ".#..##."], "...###.", "..#...."), {
    blink: face(["....##.", ".##.##."], "...###.", "..#...."),
    front: [...all(BLACK, circle(40, 8, 7.5), circle(31.5, 2.5, 4)), ...all(WHITE, circle(40, 8, 5.6), circle(31.5, 2.5, 2.4))],
  }),
  bot("😮", "Wow", BLUE, [".#...#.", ".......", "..###..", "..#.#..", "..###.."], {
    blink: ["##...##", ".......", "..###..", "..#.#..", "..###.."],
    body: ROUND,
  }),
  bot("😐", "Not sure", WHITE, face(EYES, ".#####.", ".......")),
  bot("😅", "Phew", MINT, face([".#...#.", "#.#.#.#"], "#######", ".#####."), {
    blink: face(SHUT, "#######", ".#####."),
    front: all(TEAR, drop(40, 9, 5)),
  }),
  bot("😢", "Sad", BLUE, face(EYES, ...FROWN), { front: all(TEAR, drop(7.5, 32, 4.4)) }),
  bot("😭", "Crying", BLUE, ["###.###", ".......", "..###..", ".#####.", ".#####."], {
    blink: ["###.###", ".......", ".......", "..###..", ".#####."],
    body: ROUND,
    front: all(TEAR, bar(12.3, 22, 10.5, 40, 5.4), bar(35.7, 22, 37.5, 40, 5.4)),
  }),
  bot("😡", "Angry", RED, face(["#.....#", ".##.##."], ...FROWN), {
    blink: face(["#.....#", ".##.##."], ".#####.", "......."),
    body: outline(polygon(6, 19.6, 11)),
  }),
  bot("😱", "Shocked", WHITE, ["##...##", "##...##", ".......", ...OH], {
    blink: ["##...##", "##...##", "..###..", ...OH],
    body: outline(petals(2, 20.5, 1.6)),
  }),
  bot("🤯", "Mind blown", ORANGE, ["##...##", "##...##", ".......", ...OH], {
    blink: ["##...##", "##...##", "..###..", ...OH],
    body: outline(squircle(17.5, 3.6), 24, 29),
    visor: [24, 29, 30, 21],
    gap: 3.5,
    front: [
      ...all(RED, bar(24, 7, 24, -1, 4), bar(15, 9, 10, 2, 4), bar(33, 9, 38, 2, 4)),
      ...all(YELLOW, circle(5, 11, 2.4), circle(43, 11, 2.4), circle(17, -1, 2), circle(31, -1, 2)),
    ],
  }),
  bot("😴", "Sleepy", YELLOW, [".......", "###.###", ".......", "...#...", "......."], {
    blink: [".......", "###.###", ".......", "..###..", "..###.."],
    body: CLOUD,
    front: [...all(BLACK, ...zed(33, 2, 9, 7)), ...all(WHITE, ...zed(33, 2, 9, 3.2))],
  }),
  bot("👻", "Ghost", WHITE, [".#...#.", ".#...#.", ".......", "..###..", "..###.."], {
    body: "M4 24C4 11 12 3 24 3C36 3 44 11 44 24L44 42C44 46 40 46.5 37.5 43.5C35 40.5 33 40.5 30.7 43.5C28 47 20 47 17.3 43.5C15 40.5 13 40.5 10.5 43.5C8 46.5 4 46 4 42Z",
    visor: [24, 22, 32, 23],
    gap: 3.7,
  }),
  bot("🤖", "Bot", MINT, EYES, {
    blink: ["##...##"],
    body: outline(squircle(18, 3.6), 24, 28),
    visor: [24, 27, 31, 15],
    gap: 4.4,
    back: [...all(GREY, bar(24, 11, 24, 4, 3), box(2, 22, 6, 12, 3), box(40, 22, 6, 12, 3)), ...all(RED, circle(24, 3, 4))],
  }),
  bot("💗", "Love", PINK, face(EYES, ".#...#.", "..###.."), {
    body: heart(24, 25, 20.5),
    visor: [24, 20, 30, 19],
    gap: 3.2,
  }),
];

export const WORK: BotEmoji[] = [
  bot("👍", "Good", GREEN, face(EYES, ...SMILE), { visor: [23, 20, 32, 22], gap: 3.7, front: thumb(1, YELLOW) }),
  bot("👎", "Bad", RED, face(EYES, ...FROWN), { visor: [23, 20, 32, 22], gap: 3.7, front: thumb(-1, YELLOW) }),
  bot("👋", "Hello", BLUE, face(EYES, ...SMILE), {
    visor: [23, 22, 32, 22],
    gap: 3.7,
    front: [
      ...all(BLACK, circle(39, 35, 9), bar(34, 33, 32.5, 24, 6.8), bar(38.5, 31, 38, 21, 6.8), bar(43, 32, 44, 23, 6.8)),
      ...all(YELLOW, circle(39, 35, 7), bar(34, 33, 32.5, 24, 3.8), bar(38.5, 31, 38, 21, 3.8), bar(43, 32, 44, 23, 3.8)),
    ],
  }),
  bot("👀", "Looking", PURPLE, [], {
    front: [...all("#ffffff", circle(16, 24, 7.5), circle(32, 24, 7.5)), ...all(BLACK, circle(13, 25.5, 3.6), circle(29, 25.5, 3.6))],
  }),
  bot("✅", "Done", GREEN, ["......#", ".....#.", "#...#..", ".#.#...", "..#...."]),
  bot("❌", "No", RED, ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"]),
  bot("❓", "Question", PURPLE, [".###.", "#...#", "..##.", ".....", "..#.."], { body: ROUND }),
  bot("❗", "Important", ORANGE, ["##", "##", "##", "..", "##"], { body: outline(polygon(3, 17.5, 2.6)), visor: [24, 27, 24, 22], gap: 3.6 }),
  bot("⏳", "Waiting", WHITE, ["#.#.#"], { blink: ["..#.."], gap: 4.6, body: CLOUD }),
  bot("💯", "Perfect", RED, ["#.###.###", "#.#.#.#.#", "#.#.#.#.#", "#.#.#.#.#", "#.###.###"], { visor: [24, 24, 36, 24], gap: 3.3 }),
  bot("🎉", "Celebrate", YELLOW, face([".#...#.", "#.#.#.#"], "#######", ".#####."), {
    blink: face(SHUT, "#######", ".#####."),
    body: outline(squircle(16.5, 3.6), 24, 26),
    visor: [24, 26, 28, 20],
    gap: 3.3,
    front: confetti([
      [4, 8, PINK],
      [14, 3, MINT],
      [25, 1, BLUE],
      [36, 4, RED],
      [44, 11, PURPLE],
      [3, 20, ORANGE],
      [45, 24, MINT],
      [4, 36, BLUE],
      [44, 37, PINK],
    ]),
  }),
  bot("🔥", "Fire", ORANGE, face(EYES, ...SMILE), {
    body: "M25 -1C27 7 36 11 40 20C42 16 41 13 40.5 11C46 17 47 25 45.5 31C43 41 34 47 24 47C14 47 4 41 2.5 30C1.5 22 6 16 10 11C10.5 15 12 17 14 18C14 10 19 3 25 -1Z",
    visor: [24, 30, 31, 22],
    gap: 3.6,
  }),
  bot("🚀", "Ship it", WHITE, EYES, {
    blink: ["##...##"],
    body: "M24 -2C33 4 36 13 36 22L36 35C36 37 35 38 33 38L15 38C13 38 12 37 12 35L12 22C12 13 15 4 24 -2Z",
    visor: [24, 20, 21, 13],
    gap: 2.9,
    back: [
      ...all(RED, "M13 23L4 33C3 35 3 39 5 40L14 36Z", "M35 23L44 33C45 35 45 39 43 40L34 36Z"),
      ...all(ORANGE, "M15 36L33 36C33 42 29 45 24 50C19 45 15 42 15 36Z"),
      ...all(YELLOW, "M19.5 36L28.5 36C28.5 40 27 42 24 45C21 42 19.5 40 19.5 36Z"),
    ],
    front: all(RED, bar(18, 32, 30, 32, 2.6)),
  }),
  bot("💡", "Idea", YELLOW, face(EYES, ".#...#.", "..###.."), {
    body: outline(() => 18.5, 24, 20),
    visor: [24, 20, 29, 20],
    gap: 3.4,
    back: all(GREY, box(15, 33, 18, 9, 3), box(18, 39, 12, 8, 3.5)),
  }),
  bot("💻", "Coding", BLUE, ["..#.#..", ".#...#.", "#.....#", ".#...#.", "..#.#.."], { blink: [".......", ".......", "#..##..", ".......", "......."] }),
  bot("⚡", "Fast", YELLOW, ["...##", "..##.", ".####", "..##.", ".##.."], { body: outline(polygon(6, 19.6, 11)) }),
  bot("🐛", "Bug", GREEN, EYES, {
    blink: ["##...##"],
    body: outline(() => 17, 24, 28),
    visor: [24, 23, 27, 14],
    gap: 4,
    back: all(
      "#2b9a50",
      bar(17, 13, 11, 3, 3),
      bar(31, 13, 37, 3, 3),
      circle(10.5, 3, 3.4),
      circle(37.5, 3, 3.4),
      bar(10, 21, 2, 17, 3.4),
      bar(38, 21, 46, 17, 3.4),
      bar(8, 30, 0.5, 30, 3.4),
      bar(40, 30, 47.5, 30, 3.4),
      bar(11, 38, 4, 43, 3.4),
      bar(37, 38, 44, 43, 3.4)
    ),
    front: all("#2b9a50", bar(24, 33, 24, 42, 2.2), circle(16.5, 36, 2.2), circle(31.5, 36, 2.2)),
  }),
  bot("☕", "Break", WHITE, face([".......", "###.###"], ".#...#.", "..###.."), {
    blink: face(EYES, ".#...#.", "..###.."),
    body: "M5 14L36 14L36 35C36 42 31 46 25 46L16 46C10 46 5 42 5 35Z",
    visor: [20.5, 28, 26, 19],
    gap: 3.1,
    back: [
      { d: "M34 18L38 18C50 18 50 38 38 38L34 38L34 33L38 33C43.5 33 43.5 23 38 23L34 23Z", fill: WHITE },
      ...all(GREY, bar(13, 9, 13, 4, 3), bar(20.5, 9, 20.5, 1, 3), bar(28, 9, 28, 4, 3)),
    ],
  }),
];

export const BOT_EMOJI: BotEmoji[] = [...MOODS, ...WORK];
