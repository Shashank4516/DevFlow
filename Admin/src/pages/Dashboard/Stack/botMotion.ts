/**
 * How the status bots move. Nothing here is a fixed loop: each bot has weight, springs and a
 * small "brain" that decides what to do next, so it never repeats itself exactly.
 *
 * Distances are in bot units: a bot is 20 wide, which is 20px on the board.
 * Times are in seconds. [from, to] means a random value between the two.
 */
export const BOT_MOTION = {
  physics: {
    gravity: 210, // higher = heavier, falls faster
    bounce: 0.38, // speed kept after hitting the ground: 0 = none, 1 = all
    impact: 0.11, // how much a landing squashes the body
    dropHeight: 9, // how high a card's bot falls from when the card lands in a column
  },
  // [stiffness, damping]: stiffer = quicker, more damping = less wobble
  springs: {
    eyes: [900, 52], // eyes jump first
    head: [95, 14], // the head follows, and overshoots a little
    lean: [110, 13],
    body: [420, 17], // squash and stretch
    lids: [2600, 92],
    bar: [70, 15], // the green blocks on the screen
  },
  blink: { every: [2.2, 5.5], closedFor: 0.07, twice: 0.18 }, // twice = chance of a double blink
  todo: {
    breathe: { depth: 0.085, in: 1.5, out: 2.3, rest: 0.7 },
    nodOffEvery: [5, 10], // the head sinks, then jerks back up
    nodOffLean: 17, // degrees
  },
  inprogress: {
    breathe: { depth: 0.02, in: 1.1, out: 1.3, rest: 0.2 },
    wordsPerLine: [3, 5],
    timePerWord: [0.18, 0.42],
    lineWidth: 0.5, // how far the eyes travel, 1 = edge of the face
    linesBeforeThinking: [2, 4],
    thinkFor: [0.7, 1.5], // looks up
    barEmptyFor: 0.35, // the screen empties, then fills again, once per round of reading
  },
  review: {
    breathe: { depth: 0.02, in: 1.4, out: 1.7, rest: 0.4 },
    lookFor: [0.7, 1.7], // how long it studies one spot
    reach: 0.6, // how far to the side it looks
    lean: 13, // degrees
    eyeOpens: 1.2, // size of the big eye while it studies
    closerLook: 0.35, // chance of leaning in
  },
  complete: {
    breathe: { depth: 0.03, in: 1, out: 1.2, rest: 0.2 },
    hopEvery: [2.2, 4.8],
    hopHeight: [3, 5.5],
    crouch: 0.2, // how low it ducks before jumping
    lean: 13, // degrees
  },
} as const;

export type BotStatus = "todo" | "inprogress" | "review" | "complete";
type Range = readonly [number, number];

export interface BotParts {
  body: SVGGElement;
  eyes: SVGGElement[];
  pupil: SVGGElement | null;
  snore: SVGGElement | null;
  /** In Progress has a screen for a face, which fills up with blocks. */
  screen: SVGGElement | null;
  blocks: SVGRectElement[];
}

interface Spring {
  at: number;
  speed: number;
  to: number;
  k: readonly [number, number];
}

const { physics, springs, blink } = BOT_MOTION;
const between = ([from, to]: Range) => from + Math.random() * (to - from);
const chance = (share: number) => Math.random() < share;
const side = () => (chance(0.5) ? 1 : -1);
const spring = (k: readonly [number, number], at = 0): Spring => ({ at, speed: 0, to: at, k });

const CENTER = 10;
const FLOOR = 18.8;
/** The eyes sit on a ball this big, this far apart (radians), this far above the middle. */
const BALL = 7.5;
const EYE_ANGLE = 0.44;
/** The screen of In Progress. `room` is the space for the blocks; the last one is cut off by the edge. */
export const SCREEN = { width: 13.3, height: 7.2, y: -0.86, room: 11.7, block: 4.2, blockHeight: 5.9, gap: 0.88 };
/** How full the screen is when there is no progress to show yet. */
const TWO_BLOCKS = (2 * SCREEN.block + SCREEN.gap) / SCREEN.room;
const EYE_Y: Record<BotStatus, number> = { todo: 1, inprogress: 0, review: 0, complete: 0 };

class Bot {
  eyeX = spring(springs.eyes);
  eyeY = spring(springs.eyes);
  headX = spring(springs.head);
  headY = spring(springs.head);
  lean = spring(springs.lean);
  near = spring(springs.lean, 1);
  wide = spring(springs.lean, 1);
  squash = spring(springs.body);
  lids = spring(springs.lids, 1);
  bar = spring(springs.bar, TWO_BLOCKS);
  /** Share of the subtasks that are done, if the task has any. */
  progress: number | null = null;
  height = 0;
  rise = 0;
  spin = 0;
  spinSpeed = 0;
  breath = Math.random() * 4;
  wait = 0;
  blinkIn = between(blink.every);
  isExcited = false;
  brain: Generator<number, void>;

  constructor(
    readonly parts: BotParts,
    readonly status: BotStatus,
    hasLanded: boolean,
  ) {
    this.brain = this.live(hasLanded);
  }

  look(x: number, y: number) {
    this.eyeX.to = x;
    this.eyeY.to = y;
    this.headX.to = x;
    this.headY.to = y;
  }

  /** Ducks, then pushes off. */
  *hop(height: number, crouch: number, isFlip = false): Generator<number, void> {
    this.squash.to = crouch;
    yield 0.15;
    this.squash.to = 0;
    this.squash.speed = -3.2;
    this.rise = Math.sqrt(2 * physics.gravity * height);
    const airtime = (2 * this.rise) / physics.gravity;
    if (isFlip) this.spinSpeed = 360 / airtime;
    yield airtime;
  }

  *land(): Generator<number, void> {
    this.height = physics.dropHeight;
    yield 0.55;
    if (this.status === "complete") {
      yield* this.hop(8, 0.26, true);
      yield 0.3;
    } else if (this.status === "inprogress") {
      this.lids.to = 0.1;
      yield 0.12;
      this.lids.to = 1;
      yield* this.hop(3.5, 0.18);
    } else if (this.status === "review") {
      this.near.to = 1.3;
      this.wide.to = 1.4;
      yield 0.9;
      this.near.to = 1;
    }
  }

  *live(hasLanded: boolean): Generator<number, void> {
    if (hasLanded) yield* this.land();
    else yield Math.random();
    for (;;) {
      if (this.isExcited) {
        this.look(0, 0.5);
        yield* this.hop(3.5, 0.16);
        yield 0.12;
      } else yield* this[this.status]();
    }
  }

  *todo(): Generator<number, void> {
    const m = BOT_MOTION.todo;
    const way = side();
    this.look(way * 0.15, -0.15);
    this.lean.to = way * 3;
    yield between(m.nodOffEvery);
    for (let i = 1; i <= 6; i += 1) {
      this.lean.to = (way * m.nodOffLean * i) / 6;
      this.look(way * (0.15 + i * 0.05), -0.15 - i * 0.07);
      yield 0.22;
    }
    this.lean.to = -way * 4;
    this.look(0, 0.2);
    this.squash.speed = -1.6;
    yield 0.5;
  }

  *inprogress(): Generator<number, void> {
    const m = BOT_MOTION.inprogress;
    const lines = Math.round(between(m.linesBeforeThinking));
    this.bar.to = 0;
    yield m.barEmptyFor;
    // Real progress if there is any to show; otherwise the blocks grow as the bot works.
    if (this.progress !== null) this.bar.to = this.progress;
    for (let line = 0; line < lines; line += 1) {
      const words = Math.round(between(m.wordsPerLine));
      for (let word = 0; word <= words; word += 1) {
        if (this.isExcited) return;
        this.look(m.lineWidth * ((2 * word) / words - 1), -0.18 - line * 0.13);
        this.squash.speed += 0.35;
        if (this.progress === null) this.bar.to = (line + word / words) / lines;
        yield between(m.timePerWord);
      }
    }
    const way = side();
    this.look(way * 0.45, 0.6);
    this.lean.to = way * 9;
    yield between(m.thinkFor);
    this.lean.to = 0;
  }

  *review(): Generator<number, void> {
    const m = BOT_MOTION.review;
    // Looks across to the other side more often than not.
    const way = chance(0.75) ? -Math.sign(this.headX.to || 1) : Math.sign(this.headX.to || 1);
    const x = way * between([0.45, 1]) * m.reach;
    this.wide.to = 0.95;
    this.near.to = 1;
    this.look(x, between([-0.45, 0.35]));
    this.lean.to = (x / m.reach) * m.lean;
    yield 0.28;
    this.wide.to = m.eyeOpens;
    if (chance(m.closerLook)) this.near.to = 1.1;
    yield between(m.lookFor);
  }

  *complete(): Generator<number, void> {
    const m = BOT_MOTION.complete;
    for (let rest = between(m.hopEvery); rest > 0 && !this.isExcited; rest -= 0.8) {
      const x = between([-0.4, 0.4]);
      this.look(x, between([0, 0.3]));
      this.lean.to = x * m.lean;
      yield Math.min(rest, 0.8);
    }
    const hops = chance(0.4) ? 2 : 1;
    for (let i = 0; i < hops; i += 1) {
      this.lean.to = side() * m.lean;
      this.look(0, 0.35);
      yield* this.hop(between(m.hopHeight), m.crouch);
    }
    this.lean.to = 0;
    yield 0.35;
  }

  blinkNow(dt: number) {
    if (this.status === "todo" || this.status === "complete") return; // Eyes are already closed.
    this.blinkIn -= dt;
    if (this.blinkIn > 0) return;
    if (this.lids.to === 1) {
      this.lids.to = 0.06;
      this.blinkIn = blink.closedFor;
    } else {
      this.lids.to = 1;
      this.blinkIn = chance(blink.twice) ? 0.12 : between(blink.every);
    }
  }

  step(dt: number) {
    this.wait -= dt;
    if (this.wait <= 0) this.wait = this.brain.next().value || 0;
    this.blinkNow(dt);
    [this.eyeX, this.eyeY, this.headX, this.headY, this.lean, this.near, this.wide, this.squash, this.lids, this.bar].forEach(s => {
      s.speed += ((s.to - s.at) * s.k[0] - s.speed * s.k[1]) * dt;
      s.at += s.speed * dt;
    });
    this.breath += dt;
    if (this.height > 0 || this.rise > 0) {
      this.rise -= physics.gravity * dt;
      this.height += this.rise * dt;
      this.spin += this.spinSpeed * dt;
      if (this.height <= 0) {
        const hit = -this.rise;
        this.height = 0;
        this.squash.speed += hit * physics.impact;
        this.rise = hit > 22 ? hit * physics.bounce : 0;
        this.spin = 0;
        this.spinSpeed = 0;
      }
    }
  }

  /** 0 = breathed out, 1 = full. Out is slower than in, with a pause before the next breath. */
  lungs() {
    const { in: inhale, out, rest } = BOT_MOTION[this.status].breathe;
    const t = this.breath % (inhale + out + rest);
    if (t < inhale) return (1 - Math.cos((t / inhale) * Math.PI)) / 2;
    if (t < inhale + out) return (1 + Math.cos(((t - inhale) / out) * Math.PI)) / 2;
    return 0;
  }

  draw() {
    const { body, eyes, pupil, snore, screen, blocks } = this.parts;
    const air = this.lungs();
    // What the body loses in height it gains in width.
    const squash = Math.max(-0.3, Math.min(0.34, this.squash.at));
    const tall = (1 - squash) * (1 + (air - 0.5) * BOT_MOTION[this.status].breathe.depth * 2) * this.near.at;
    const broad = (1 + squash * 0.7) * this.near.at;
    const x = CENTER + this.headX.at * 1.6;
    body.setAttribute(
      "transform",
      `translate(${x.toFixed(2)} ${(FLOOR - this.height).toFixed(2)}) scale(${broad.toFixed(3)} ${tall.toFixed(3)}) translate(${-CENTER} ${-FLOOR}) rotate(${(this.lean.at + this.spin).toFixed(1)} ${CENTER} ${CENTER})`,
    );
    // As the ball turns, the far eye slides to the edge and narrows.
    const turn = (this.eyeX.at * 0.65 + this.headX.at * 0.35) * 0.72;
    const y = CENTER + EYE_Y[this.status] - (this.eyeY.at * 0.65 + this.headY.at * 0.35) * 3.4;
    if (screen) {
      // The screen turns with the head. Blinking squeezes the blocks.
      screen.setAttribute("transform", `translate(${(CENTER + Math.sin(turn) * 2).toFixed(2)} ${(CENTER + SCREEN.y + (y - CENTER) * 0.3).toFixed(2)}) scale(${Math.cos(turn).toFixed(3)} 1)`);
      const filled = Math.max(0, Math.min(1, this.bar.at)) * SCREEN.room;
      const open = Math.max(0.1, this.lids.at) * SCREEN.blockHeight;
      blocks.forEach((block, n) => {
        const start = n * (SCREEN.block + SCREEN.gap);
        block.setAttribute("width", Math.max(0, Math.min(SCREEN.block, filled - start)).toFixed(2));
        block.setAttribute("height", open.toFixed(2));
        block.setAttribute("y", (-open / 2).toFixed(2));
      });
    }
    eyes.forEach((eye, i) => {
      const angle = turn + (i ? EYE_ANGLE : -EYE_ANGLE);
      const size = this.status === "review" && i === 0 ? this.wide.at : 1;
      const wide = Math.max(0.15, Math.cos(angle) / Math.cos(EYE_ANGLE)) * size;
      const open = Math.max(0.06, this.lids.at) * size;
      eye.setAttribute("transform", `translate(${(CENTER + Math.sin(angle) * BALL).toFixed(2)} ${y.toFixed(2)}) scale(${wide.toFixed(3)} ${open.toFixed(3)})`);
    });
    pupil?.setAttribute("transform", `translate(${(this.eyeX.at * 1.6).toFixed(2)} ${(-this.eyeY.at * 1.6).toFixed(2)})`);
    if (snore) {
      // A "z" leaves with every breath out.
      const { in: inhale, out, rest } = BOT_MOTION.todo.breathe;
      const t = Math.max(0, ((this.breath % (inhale + out + rest)) - inhale) / (out + rest));
      snore.setAttribute("transform", `translate(${(15.6 + t * 2 + Math.sin(t * 7) * 0.6).toFixed(2)} ${(4.5 - t * 5.5).toFixed(2)}) scale(${(0.6 + t * 0.5).toFixed(2)})`);
      snore.setAttribute("opacity", Math.sin(t * Math.PI).toFixed(2));
    }
  }
}

/* ─── One loop moves every bot on the page ─── */

const STEP = 1 / 120;
const bots = new Set<Bot>();
let frame = 0;
let last = 0;

const tick = (now: number) => {
  // After a pause (another tab was open) the bots carry on instead of catching up.
  const steps = Math.max(1, Math.round(Math.min((now - last) / 1000, 0.05) / STEP));
  last = now;
  bots.forEach(bot => {
    for (let i = 0; i < steps; i += 1) bot.step(STEP);
    bot.draw();
  });
  frame = requestAnimationFrame(tick);
};

/** Brings a bot to life. Returns how to excite it (a card is held over its column), set its progress and stop it. */
export const startBot = (parts: BotParts, status: BotStatus, { hasLanded = false, isStill = false }) => {
  const bot = new Bot(parts, status, hasLanded);
  if (isStill || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    bot.breath = 2.6; // Mid-breath, with its "z" showing
    bot.draw();
    return {
      excite: () => undefined,
      setProgress: (progress: number | null) => {
        bot.bar.at = progress ?? TWO_BLOCKS;
        bot.draw();
      },
      stop: () => undefined,
    };
  }
  bot.draw();
  bots.add(bot);
  if (!frame) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  return {
    excite: (isExcited: boolean) => {
      if (isExcited && !bot.isExcited) bot.wait = 0;
      bot.isExcited = isExcited;
    },
    setProgress: (progress: number | null) => {
      bot.progress = progress;
      if (progress !== null) bot.bar.to = progress;
    },
    stop: () => {
      bots.delete(bot);
      if (bots.size) return;
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
};
