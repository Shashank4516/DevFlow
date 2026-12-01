import { useCallback, useEffect, useRef } from "react";

import { isDemoMode, usesShowcaseBackend } from "../demo";

const BACKEND = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/$/, "");
const ENABLED = !!BACKEND && (!isDemoMode || usesShowcaseBackend);
/** While typing, tell the server at most this often (receivers keep it 6 s). */
const REPEAT_MS = 3000;

export type TypingTarget = { isChannel: boolean; id: string } | null;

const post = (target: NonNullable<TypingTarget>, typing: boolean) => {
  fetch(`${BACKEND}/api/typing.php`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(
      target.isChannel ? { channel_id: target.id, typing } : { to_user_id: target.id, typing },
    ),
    keepalive: !typing, // A "stopped" sent while the page closes still arrives.
  }).catch(() => {
    // Only an indicator: the receiver hides it by itself after a few seconds.
  });
};

/**
 * Tells the other people in the chat that you are typing. Call `onText` with the message
 * box's text on every change, and `stop` once the message is sent.
 */
export const useTypingSender = (target: TypingTarget) => {
  const lastSentRef = useRef(0);
  const targetRef = useRef(target);
  const targetKey = target ? `${target.isChannel ? "c" : "d"}:${target.id}` : "";

  const stop = useCallback(() => {
    const current = targetRef.current;
    if (!ENABLED || !current || !lastSentRef.current) return;
    lastSentRef.current = 0;
    post(current, false);
  }, []);

  const onText = useCallback(
    (text: string) => {
      const current = targetRef.current;
      if (!ENABLED || !current) return;
      if (!text.trim()) {
        stop();
        return;
      }
      const now = Date.now();
      if (now - lastSentRef.current < REPEAT_MS) return;
      lastSentRef.current = now;
      post(current, true);
    },
    [stop],
  );

  // Switching chats (or leaving) stops "typing" in the previous one.
  useEffect(() => {
    targetRef.current = target;
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  return { onText, stop };
};
