import { useEffect } from "react";
import { useDispatch } from "react-redux";

import { getChannels, getDirectMessages, setUserPresence } from "../redux/actions";
import { isDemoMode, usesShowcaseBackend } from "../demo";
import { TypingPerson, clearTyping, setTyping } from "../helpers/typingStore";

const BACKEND = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");
/** The in-browser demo has no server to stream from. */
const HAS_STREAM = !!BACKEND && (!isDemoMode || usesShowcaseBackend);

/** Fired on `window` when the server says the notification feed changed. */
export const NOTIFICATIONS_CHANGED = "devflow:notifications-changed";

type LiveEvent =
  | { type: "ready" }
  | { type: "channels_changed"; channelId?: string }
  | { type: "notification"; kind: string }
  | { type: "presence"; userId: number; status: string }
  | { type: "typing"; chat: "dm" | "channel"; chatId: string; user: TypingPerson; typing: boolean };

/**
 * A page that stays hidden this long (phone app in the background, another tab in front)
 * closes its stream, so friends see you go offline. It reopens when the page is visible again.
 */
const HIDDEN_CLOSE_MS = 30_000;

/**
 * Listens to the API's live event stream (Server-Sent Events) while signed in, so that
 * changes made by other people show up without a refresh: a channel someone adds you to,
 * new notifications, friends coming online or going away. EventSource reconnects by itself
 * if the connection drops.
 */
export const useLiveEvents = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    if (!HAS_STREAM || typeof EventSource === "undefined") return undefined;

    let source: EventSource | null = null;
    let connectedBefore = false;
    let hiddenTimer: number | undefined;

    const onMessage = (message: MessageEvent) => {
      let event: LiveEvent;
      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }
      switch (event.type) {
        case "ready":
          // After a reconnect, catch up on anything missed while offline.
          if (connectedBefore) {
            dispatch(getChannels());
            dispatch(getDirectMessages());
            window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
          }
          connectedBefore = true;
          break;
        case "channels_changed":
          dispatch(getChannels());
          break;
        case "notification":
          window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
          if (event.kind === "channel_added") dispatch(getChannels());
          break;
        case "presence":
          dispatch(setUserPresence(event.userId, event.status));
          break;
        case "typing": {
          const key = `${event.chat}:${event.chatId}`;
          if (event.typing) setTyping(key, event.user);
          else clearTyping(key, event.user.id);
          break;
        }
      }
    };

    const open = () => {
      if (source) return;
      source = new EventSource(`${BACKEND}/api/events/stream`, { withCredentials: true });
      source.onmessage = onMessage;
    };
    const close = () => {
      source?.close();
      source = null;
    };

    const onVisibility = () => {
      window.clearTimeout(hiddenTimer);
      if (document.visibilityState === "visible") open();
      else hiddenTimer = window.setTimeout(close, HIDDEN_CLOSE_MS);
    };

    // Connect now; a page opened in the background closes again after HIDDEN_CLOSE_MS.
    open();
    if (document.visibilityState !== "visible") hiddenTimer = window.setTimeout(close, HIDDEN_CLOSE_MS);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(hiddenTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    };
  }, [dispatch]);
};
