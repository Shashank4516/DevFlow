import { useEffect, useRef } from "react";

/** How far to drag before letting go starts a reply. */
const TRIGGER_PX = 64;
/** The row can't be dragged further than this; past the trigger it moves with resistance. */
const MAX_PX = 96;
/** Movement needed before we decide whether this is a swipe or a scroll. */
const AXIS_LOCK_PX = 10;

/** Controls inside a message that should keep their own touch behaviour. */
const IGNORE_SELECTOR = "button:not(.om-quote), a, input, textarea, select, audio, video, [role='slider'], [data-no-swipe]";

/**
 * WhatsApp-style swipe to reply on touch screens: drag a message to the right,
 * a reply arrow fades in, and letting go past the threshold starts a reply.
 *
 * The row is moved directly through its style so a drag never re-renders React.
 * Mouse input is ignored, so desktop behaviour is unchanged.
 */
export function useSwipeToReply<Row extends HTMLElement, Icon extends HTMLElement>(
  onReply: () => void,
  enabled = true,
) {
  const rowRef = useRef<Row>(null);
  const iconRef = useRef<Icon>(null);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;

  useEffect(() => {
    const row = rowRef.current;
    if (!row || !enabled) return;

    let pointerId = -1;
    let startX = 0;
    let startY = 0;
    let tracking = false;
    let axis: "x" | "y" | null = null;
    let armed = false;
    let suppressClick = false;

    const paint = (x: number, animate: boolean) => {
      const transition = animate ? "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
      row.style.transition = transition;
      row.style.transform = x ? `translate3d(${x}px, 0, 0)` : "";
      const icon = iconRef.current;
      if (icon) {
        const progress = Math.min(x / TRIGGER_PX, 1);
        icon.style.transition = animate ? "opacity 180ms ease, transform 180ms ease" : "none";
        icon.style.opacity = String(progress);
        icon.style.transform = `translateY(-50%) scale(${0.6 + 0.4 * progress})`;
      }
    };

    const setArmed = (next: boolean) => {
      if (next === armed) return;
      armed = next;
      iconRef.current?.classList.toggle("is-armed", armed);
      // A short tick when the swipe crosses the threshold, where the device supports it.
      if (armed) navigator.vibrate?.(10);
    };

    const finish = (commit: boolean) => {
      if (!tracking) return;
      tracking = false;
      if (axis === "x") {
        suppressClick = true;
        window.setTimeout(() => (suppressClick = false), 0);
        if (commit && armed) onReplyRef.current();
      }
      setArmed(false);
      axis = null;
      paint(0, true);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      if ((event.target as Element | null)?.closest(IGNORE_SELECTOR)) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      tracking = true;
      axis = null;
      // Line the arrow up with the middle of the bubble.
      const icon = iconRef.current;
      if (icon) icon.style.top = `${row.offsetTop + row.offsetHeight / 2}px`;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!tracking || event.pointerId !== pointerId) return;
      const moveX = event.clientX - startX;
      const moveY = event.clientY - startY;

      if (!axis) {
        if (Math.abs(moveX) < AXIS_LOCK_PX && Math.abs(moveY) < AXIS_LOCK_PX) return;
        // Only a rightward, mostly horizontal drag is a swipe; anything else is left to scrolling.
        axis = moveX > 0 && Math.abs(moveX) > Math.abs(moveY) ? "x" : "y";
        if (axis === "y") {
          tracking = false;
          return;
        }
        row.setPointerCapture?.(pointerId);
      }

      const pull = Math.max(moveX, 0);
      const offset =
        pull <= TRIGGER_PX ? pull : Math.min(TRIGGER_PX + (pull - TRIGGER_PX) * 0.35, MAX_PX);
      paint(offset, false);
      setArmed(pull >= TRIGGER_PX);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId === pointerId) finish(true);
    };
    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerId === pointerId) finish(false);
    };
    // A swipe shouldn't also count as a tap on whatever was under the finger.
    const onClickCapture = (event: MouseEvent) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopPropagation();
    };

    row.addEventListener("pointerdown", onPointerDown);
    row.addEventListener("pointermove", onPointerMove);
    row.addEventListener("pointerup", onPointerUp);
    row.addEventListener("pointercancel", onPointerCancel);
    row.addEventListener("click", onClickCapture, true);
    return () => {
      row.removeEventListener("pointerdown", onPointerDown);
      row.removeEventListener("pointermove", onPointerMove);
      row.removeEventListener("pointerup", onPointerUp);
      row.removeEventListener("pointercancel", onPointerCancel);
      row.removeEventListener("click", onClickCapture, true);
      row.style.transform = "";
      row.style.transition = "";
    };
  }, [enabled]);

  return { rowRef, iconRef };
}
