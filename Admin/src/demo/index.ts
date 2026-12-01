/**
 * Demo mode: run the app with no PHP backend, MySQL or Firebase.
 * Start it with `npm run demo`, which loads `.env.demo`. Normal `npm run dev` and
 * `npm run build` never enable it.
 */
export const isDemoMode = import.meta.env.VITE_DEMO_MODE === "true";

/**
 * Showcase mode (`npm run showcase`): the demo UI, but requests go to the local Express
 * server in `server/` instead of being answered inside the browser.
 */
export const usesShowcaseBackend =
  isDemoMode && import.meta.env.VITE_DEMO_BACKEND === "express";

export const DEMO_CALLS_DISABLED_MESSAGE =
  "Live video calling needs the real-time backend, which is switched off in this demo.";
