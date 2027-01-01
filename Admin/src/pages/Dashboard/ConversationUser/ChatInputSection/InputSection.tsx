import React, { useLayoutEffect, useRef } from "react";

interface InputSectionProps {
  value: null | string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  inputRef: React.RefObject<HTMLTextAreaElement>;
  onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onCaretChange?: (position: number) => void;
  onSubmit: () => void;
}

/** The message text: grows with what you type. Enter sends, Shift+Enter starts a new line. */
const InputSection = ({
  value,
  onChange,
  disabled,
  placeholder,
  inputRef,
  onKeyDown,
  onCaretChange,
  onSubmit,
}: InputSectionProps) => {
  const text = value || "";
  const lastWidthRef = useRef(0);

  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return undefined;
    const fit = () => {
      box.style.height = "auto";
      box.style.height = `${box.scrollHeight}px`; // the stylesheet caps it, then it scrolls
    };
    fit();
    // A narrower box wraps the same text onto more lines.
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (box.offsetWidth === lastWidthRef.current) return;
      lastWidthRef.current = box.offsetWidth;
      fit();
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [text, inputRef]);

  return (
    <textarea
      id="chat-input"
      className="om-composer__input"
      rows={1}
      maxLength={5000}
      placeholder={placeholder}
      aria-label={placeholder}
      value={text}
      disabled={!!disabled}
      ref={inputRef}
      onChange={e => {
        onChange(e.target.value);
        onCaretChange?.(e.target.selectionStart ?? e.target.value.length);
      }}
      onSelect={e => onCaretChange?.(e.currentTarget.selectionStart ?? 0)}
      onKeyDown={e => {
        onKeyDown?.(e);
        // While composing (Japanese, Chinese…) Enter picks a word, so it must not send.
        if (e.key !== "Enter" || e.shiftKey || e.defaultPrevented || e.nativeEvent.isComposing) return;
        e.preventDefault();
        onSubmit();
      }}
      autoComplete="off"
    />
  );
};
export default InputSection;
