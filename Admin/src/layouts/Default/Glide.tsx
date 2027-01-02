import React, { useEffect, useLayoutEffect, useRef } from "react";

/** Puts a highlight behind `target`. It slides there if it was showing, and fades in if it wasn't. */
const moveTo = (pill: HTMLElement, target: Element | null | undefined, canSlide = true) => {
  const box = target?.getBoundingClientRect();
  if (!box?.width) {
    delete pill.dataset.shown;
    return;
  }
  const nav = pill.parentElement!;
  const from = nav.getBoundingClientRect();
  const jumps = !canSlide || !pill.dataset.shown;
  if (jumps) pill.style.transition = "none";
  // Positions count from inside the navigation's border.
  const x = box.left - from.left - nav.clientLeft;
  const y = box.top - from.top - nav.clientTop;
  pill.style.transform = `translate(${x}px, ${y}px)`;
  pill.style.width = `${box.width}px`;
  pill.style.height = `${box.height}px`;
  if (jumps) {
    pill.getBoundingClientRect(); // Applies the jump before the transitions are back on.
    pill.style.transition = "";
  }
  pill.dataset.shown = "true";
};

/** Long enough to cross the gap between two items. */
const LEAVE_MS = 120;

/**
 * The highlights of a navigation: one on the current page, one that follows the mouse. First child of
 * the navigation; the parts of its items to highlight have `data-glide`, and the current item `is-active`.
 */
const Glide = ({ current }: { current: string }) => {
  const currentRef = useRef<HTMLSpanElement>(null);
  const hoverRef = useRef<HTMLSpanElement>(null);

  const toCurrent = (canSlide: boolean) => {
    const pill = currentRef.current;
    if (!pill) return;
    moveTo(pill, pill.parentElement!.querySelector(".is-active[data-glide], .is-active [data-glide]"), canSlide);
  };

  useLayoutEffect(() => toCurrent(true), [current]);

  useEffect(() => {
    const pill = hoverRef.current!;
    const nav = pill.parentElement!;
    let leaving: number | undefined;

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const item = (event.target as Element).closest("button");
      const target = item?.matches("[data-glide]") ? item : item?.querySelector("[data-glide]");
      window.clearTimeout(leaving);
      if (target) moveTo(pill, target);
      else leaving = window.setTimeout(() => moveTo(pill, null), LEAVE_MS);
    };
    const onLeave = () => {
      window.clearTimeout(leaving);
      moveTo(pill, null);
    };
    // The items moved, not the highlight: no sliding.
    const onLayout = () => {
      toCurrent(false);
      onLeave();
    };

    const observer = new ResizeObserver(onLayout);
    observer.observe(nav);
    nav.addEventListener("pointerover", onOver);
    nav.addEventListener("pointerleave", onLeave);
    nav.addEventListener("scroll", onLayout, true);
    return () => {
      window.clearTimeout(leaving);
      observer.disconnect();
      nav.removeEventListener("pointerover", onOver);
      nav.removeEventListener("pointerleave", onLeave);
      nav.removeEventListener("scroll", onLayout, true);
    };
  }, []);

  return (
    <>
      <span ref={currentRef} className="om-glide" aria-hidden />
      <span ref={hoverRef} className="om-glide om-glide--hover" aria-hidden />
    </>
  );
};

export default Glide;
