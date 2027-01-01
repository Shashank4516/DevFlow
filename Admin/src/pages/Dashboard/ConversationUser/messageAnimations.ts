/**
 * Message motion: a new message fades in while rising a few pixels, and the conversation
 * glides up to make room. Short and flat, with no bounce.
 */
import gsap from "gsap";

const DURATION = 0.28;
const GLIDE = "power3.out";

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Plays the entrance for one new row. The list must already be in its final position. */
export const animateMessageIn = (row: HTMLElement) => {
  if (prefersReducedMotion()) return;
  const target = row.querySelector<HTMLElement>(".om-msg__row");
  if (!target) return;
  gsap.fromTo(
    target,
    { y: 8, opacity: 0 },
    { y: 0, opacity: 1, duration: DURATION, ease: GLIDE, clearProps: "transform,opacity" },
  );
};

/** The typing row arrives the same way a message does. */
export const animateTypingIn = (row: HTMLElement) => {
  if (prefersReducedMotion()) return;
  gsap.fromTo(
    row,
    { y: 6, opacity: 0 },
    { y: 0, opacity: 1, duration: DURATION, ease: GLIDE, clearProps: "transform,opacity" },
  );
};

/** Glides the list from `fromY` back to its natural position. */
export const slideListUp = (list: HTMLElement, fromY: number, onComplete: () => void) => {
  if (prefersReducedMotion() || Math.abs(fromY) < 1) {
    onComplete();
    return;
  }
  gsap.fromTo(
    list,
    { y: fromY },
    {
      y: 0,
      duration: DURATION,
      ease: GLIDE,
      overwrite: true,
      clearProps: "transform",
      onComplete,
    },
  );
};

/** Removes any list offset left by an earlier slide and returns what it was. */
export const settleList = (list: HTMLElement) => {
  gsap.killTweensOf(list);
  const currentY = Number(gsap.getProperty(list, "y")) || 0;
  gsap.set(list, { y: 0 });
  return currentY;
};
