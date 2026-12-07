import { useEffect } from "react";

/**
 * Keeps the mobile chat sized to the part of the screen the keyboard leaves visible.
 *
 * When the on-screen keyboard opens, phones shrink the *visual* viewport but often not the
 * layout one, so a full-height chat leaves its message box floating with a gap above the
 * keyboard (or hidden under it). This publishes the visible area as CSS variables:
 *   --vv-height  height of the visible area
 *   --vv-top     how far the browser has panned the page down
 * and sets `data-keyboard="open"` on <html> while the keyboard is up.
 */
export const useKeyboardViewport = () => {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const root = document.documentElement;

    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--vv-height", `${vv.height}px`);
        root.style.setProperty("--vv-top", `${vv.offsetTop}px`);
        // A keyboard takes well over 150px; smaller changes are browser toolbars.
        const keyboardOpen = window.innerHeight - vv.height > 150;
        if (keyboardOpen) root.dataset.keyboard = "open";
        else delete root.dataset.keyboard;
      });
    };

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      root.style.removeProperty("--vv-height");
      root.style.removeProperty("--vv-top");
      delete root.dataset.keyboard;
    };
  }, []);
};
