import React, { useEffect, useRef } from "react";

interface MoreMenuProps {
  isOpen: boolean;
  onSelectImages: (images: Array<any>) => void;
  onToggle: () => any;
  onSelectFiles: (files: Array<any>) => void;
  /** Starts recording a voice message. */
  onRecordVoice?: () => void;
  recordingDisabled?: boolean;
}

/** What the "+" button beside the message box can add. */
const MoreMenu = ({
  isOpen,
  onSelectImages,
  onToggle,
  onSelectFiles,
  onRecordVoice,
  recordingDisabled,
}: MoreMenuProps) => {
  const ref = useRef<HTMLDivElement>(null);

  // Close on a click outside, or Escape.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (ref.current?.contains(target) || target.closest(".ws-composer__plus")) return;
      onToggle();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onToggle();
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onToggle]);

  if (!isOpen) return null;

  const pick = (handler: (files: any[]) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) handler(files);
    e.target.value = "";
    onToggle();
  };

  return (
    <div className="ws-attach-menu" ref={ref} role="menu">
      <label className="ws-attach-menu__item" role="menuitem">
        <input type="file" className="d-none" multiple accept="image/png, image/jpeg, image/gif, image/webp" onChange={pick(onSelectImages)} />
        <span className="ws-attach-menu__icon is-photo">
          <i className="bx bx-image" />
        </span>
        Photo
      </label>
      <label className="ws-attach-menu__item" role="menuitem">
        <input type="file" className="d-none" multiple onChange={pick(onSelectFiles)} />
        <span className="ws-attach-menu__icon is-file">
          <i className="bx bx-paperclip" />
        </span>
        File
      </label>
      {onRecordVoice && (
        <button
          type="button"
          className="ws-attach-menu__item"
          role="menuitem"
          disabled={recordingDisabled}
          onClick={() => {
            onToggle();
            onRecordVoice();
          }}
        >
          <span className="ws-attach-menu__icon is-voice">
            <i className="bx bx-microphone" />
          </span>
          Voice message
        </button>
      )}
    </div>
  );
};

export default MoreMenu;
