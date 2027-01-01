/**
 * Sample "video feeds" for demo mode, from the Figma design. Loaded lazily, so that
 * they stay out of normal builds. Live calling is off in the demo.
 */
import mainFeed from "./video-call/main.jpg";
import cassie from "./video-call/thumb-1.jpg";
import alice from "./video-call/thumb-2.jpg";
import theresa from "./video-call/thumb-3.jpg";
import christian from "./video-call/thumb-4.jpg";
import { DEMO_USER_ID } from "./demoData";

export type DemoFeed = {
  image: string;
  /** Framed for the big video, not for a thumbnail. */
  isMainFeed?: boolean;
  /** This photo has black bars at its edges, which the zoom hides. */
  zoom?: number;
};

const MAIN_FEED: DemoFeed = { image: mainFeed, isMainFeed: true };
const CASSIE: DemoFeed = { image: cassie };
const ALICE: DemoFeed = { image: alice };
const THERESA: DemoFeed = { image: theresa, zoom: 1.45 };
const CHRISTIAN: DemoFeed = { image: christian };

/** Matches each demo teammate to a feed. Anyone not listed joins with their camera off. */
const FEEDS: Record<string, DemoFeed> = {
  [DEMO_USER_ID]: CHRISTIAN,
  9002: MAIN_FEED, // Aarav
  9003: CASSIE, // Priya
  9004: MAIN_FEED, // Rohan
  9005: ALICE, // Ananya
  9007: THERESA, // Neha
};

export const demoFeedFor = (userId: string | number) => FEEDS[String(userId)] || null;
