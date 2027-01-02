import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";

import { BotEmoji } from ".";
import { BOT_EMOJI, MOODS, WORK, type BotEmoji as Emoji } from "./collection";

const RECENT_KEY = "devflow-recent-emoji";
const RECENT_COUNT = 8;

const readRecent = (): string[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(saved) ? saved.filter(char => typeof char === "string") : [];
  } catch {
    return [];
  }
};
const saveRecent = (char: string) => {
  try {
    const recent = [char, ...readRecent().filter(known => known !== char)].slice(0, RECENT_COUNT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Storage is off or full: the picker just has no recent row.
  }
};

/**
 * Puts an emoji where the cursor is in a text box, and the cursor after it. On touch screens the
 * box is not focused, which would open the keyboard over the picker.
 */
export const useInsertEmoji = (
  ref: React.RefObject<HTMLTextAreaElement | HTMLInputElement>,
  text: string,
  onChange: (text: string, caret: number) => void
) => {
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current === null) return;
    if (!window.matchMedia("(pointer: coarse)").matches) ref.current?.focus();
    ref.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [text, ref]);
  return (char: string) => {
    const box = ref.current;
    const limit = box?.maxLength ?? -1;
    if (limit >= 0 && text.length + char.length > limit) return;
    const start = box?.selectionStart ?? text.length;
    const end = box?.selectionEnd ?? start;
    caret.current = start + char.length;
    onChange(text.slice(0, start) + char + text.slice(end), caret.current);
  };
};

interface EmojiButtonProps {
  className?: string;
  disabled?: boolean;
  onPick: (char: string) => void;
}

/**
 * The emoji button of a message box, with the picker it opens. The picker sits above the nearest
 * positioned parent, and stays open so several can be picked.
 */
const EmojiButton = ({ className, disabled, onPick }: EmojiButtonProps) => {
  const [isOpen, setIsOpen] = useState(false);
  // Read when it opens, so the rows don't move while you are picking.
  const [recent, setRecent] = useState<Emoji[]>([]);
  const wrapRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" && !wrapRef.current?.contains(event.target as Node)) setIsOpen(false); // Sent.
      if (event.key !== "Escape") return;
      // Closes the picker only, not the window it is in (those listen for the key coming up).
      event.stopPropagation();
      document.addEventListener("keyup", up => up.stopPropagation(), { capture: true, once: true });
      setIsOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [isOpen]);

  const toggle = () => {
    if (!isOpen) {
      const chars = readRecent();
      setRecent(chars.flatMap(char => BOT_EMOJI.find(emoji => emoji.char === char) ?? []));
    }
    setIsOpen(!isOpen);
  };

  const sections = [
    { title: "Recent", emoji: recent },
    { title: "Moods", emoji: MOODS },
    { title: "Work", emoji: WORK },
  ].filter(({ emoji }) => emoji.length);

  return (
    <span className="om-emoji" ref={wrapRef}>
      <button
        type="button"
        className={className}
        disabled={disabled}
        aria-label="Add an emoji"
        title="Add an emoji"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        // Keeps the cursor in the text box.
        onMouseDown={event => event.preventDefault()}
        onClick={toggle}
      >
        <Smile size={16} aria-hidden />
      </button>
      {isOpen && (
        <div className="om-emoji-picker" role="dialog" aria-label="Emoji">
          {sections.map(({ title, emoji: list }) => (
            <section key={title} aria-label={title}>
              <h4>{title}</h4>
              <div className="om-emoji-picker__grid">
                {list.map(emoji => (
                  <button
                    key={emoji.char}
                    type="button"
                    className="om-emoji-picker__item"
                    aria-label={emoji.name}
                    title={emoji.name}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => {
                      saveRecent(emoji.char);
                      onPick(emoji.char);
                    }}
                  >
                    <BotEmoji emoji={emoji} isStill />
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </span>
  );
};

export default EmojiButton;
