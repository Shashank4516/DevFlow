/**
 * Scrolls the open chat to a message and lights it up for a moment.
 * Returns false when that message is not in the loaded part of the chat.
 */
export const jumpToMessage = (messageId: string | number) => {
  const row = document.querySelector<HTMLElement>(
    `#chat-conversation-list li[data-mid="${CSS.escape(String(messageId))}"] .om-msg__row`,
  );
  if (!row) return false;
  const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  row.scrollIntoView({ behavior: isCalm ? "auto" : "smooth", block: "center" });
  row.classList.remove("om-pin-flash");
  void row.offsetWidth; // restarts the flash when it is already running
  row.classList.add("om-pin-flash");
  return true;
};
