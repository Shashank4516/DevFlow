import { useEffect } from "react";
import { useDispatch } from "react-redux";

import { getChannels, getDirectMessages, setUserPresence } from "../redux/actions";
import { isDemoMode, usesShowcaseBackend } from "../demo";

const BACKEND = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");
/** The in-browser demo has no server to stream from. */
const HAS_STREAM = !!BACKEND && (!isDemoMode || usesShowcaseBackend);

/** Fired on `window` when the server says the notification feed changed. */
export const NOTIFICATIONS_CHANGED = "devflow:notifications-changed";

type LiveEvent =
  | { type: "ready" }
  | { type: "channels_changed"; channelId?: string }
  | { type: "notification"; kind: string }
  | { type: "presence"; userId: number; status: string };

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

    const source = new EventSource(`${BACKEND}/api/events/stream`, { withCredentials: true });
    let connectedBefore = false;

    source.onmessage = message => {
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
      }
    };

    return () => source.close();
  }, [dispatch]);
};
