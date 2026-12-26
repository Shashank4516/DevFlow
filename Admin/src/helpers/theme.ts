import { useSyncExternalStore } from "react";

/**
 * Light / dark theme. The choice ("system", "light" or "dark") is kept in localStorage;
 * "system" follows the device and updates live when the device switches.
 * index.html applies the saved theme before the app loads, so a dark page never flashes white.
 */
export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const KEY = "devflow_theme";
const listeners = new Set<() => void>();
const darkQuery = () => window.matchMedia?.("(prefers-color-scheme: dark)");

export const getThemePref = (): ThemePref => {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
  } catch {
    // Storage blocked: fall back to the device.
  }
  return "system";
};

export const resolveTheme = (pref: ThemePref): Theme =>
  pref === "system" ? (darkQuery()?.matches ? "dark" : "light") : pref;

/** Puts the theme on <html> and <body>, where Bootstrap and the app's styles look for it. */
export const applyTheme = (theme: Theme) => {
  for (const el of [document.documentElement, document.body]) {
    if (!el) continue;
    el.setAttribute("data-bs-theme", theme);
  }
  document.documentElement.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#08090a" : "#2A85FF");
};

export const setThemePref = (pref: ThemePref) => {
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    // Still applies for this visit.
  }
  // A short cross-fade, unless the user asked for less motion.
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (!reduce) {
    document.body.classList.add("om-theme-switching");
    window.setTimeout(() => document.body.classList.remove("om-theme-switching"), 260);
  }
  applyTheme(resolveTheme(pref));
  listeners.forEach(fn => fn());
};

/** Applies the saved theme and follows the device while the choice is "system". */
export const watchTheme = () => {
  applyTheme(resolveTheme(getThemePref()));
  const query = darkQuery();
  const onChange = () => {
    if (getThemePref() === "system") {
      applyTheme(resolveTheme("system"));
      listeners.forEach(fn => fn());
    }
  };
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** The current choice, for the theme switch. */
export const useThemePref = () => useSyncExternalStore(subscribe, getThemePref);
