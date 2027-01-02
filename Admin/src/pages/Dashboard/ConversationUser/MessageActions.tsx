import React, { useEffect, useState } from "react";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import { Check, Copy, CornerUpLeft, Ellipsis, Forward, Pin, PinOff, Trash2 } from "lucide-react";

interface MessageActionsProps {
  /** Empty for photos and files without text: there is nothing to copy. */
  text?: string;
  isPinned: boolean;
  /** Only your own messages can be deleted. */
  canDelete: boolean;
  onReply: () => void;
  onTogglePin: () => void;
  onForward: () => void;
  onDelete: () => void;
}

/** The bar at a message's top right: shown on hover or focus; on touch screens, only the menu. */
const MessageActions = ({
  text,
  isPinned,
  canDelete,
  onReply,
  onTogglePin,
  onForward,
  onDelete,
}: MessageActionsProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = window.setTimeout(() => setIsCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [isCopied]);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(text || "");
      setIsCopied(true);
    } catch {
      // The browser refused (no permission): the tick simply doesn't show.
    }
  };
  const pinLabel = isPinned ? "Unpin" : "Pin";
  const PinIcon = isPinned ? PinOff : Pin;

  return (
    <div className="om-msg__actions" role="group" aria-label="Message actions">
      <button type="button" className="is-quick" onClick={onReply} title="Reply" aria-label="Reply">
        <CornerUpLeft size={15} />
      </button>
      {text && (
        <button
          type="button"
          className="is-quick"
          onClick={onCopy}
          title={isCopied ? "Copied" : "Copy text"}
          aria-label={isCopied ? "Copied" : "Copy text"}
        >
          {isCopied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      )}
      <button type="button" className="is-quick" onClick={onTogglePin} title={pinLabel} aria-label={pinLabel}>
        <PinIcon size={15} />
      </button>
      <Dropdown isOpen={isOpen} toggle={() => setIsOpen(open => !open)}>
        <DropdownToggle tag="button" type="button" title="More" aria-label="More message options">
          <Ellipsis size={15} />
        </DropdownToggle>
        <DropdownMenu end className="app-menu">
          <DropdownItem className="app-menu__item" onClick={onReply}>
            <CornerUpLeft size={15} /> Reply
          </DropdownItem>
          {text && (
            <DropdownItem className="app-menu__item" onClick={onCopy}>
              <Copy size={15} /> Copy text
            </DropdownItem>
          )}
          <DropdownItem className="app-menu__item" onClick={onTogglePin}>
            <PinIcon size={15} /> {pinLabel}
          </DropdownItem>
          <DropdownItem className="app-menu__item" onClick={onForward}>
            <Forward size={15} /> Forward
          </DropdownItem>
          {canDelete && (
            <>
              <DropdownItem divider />
              <DropdownItem className="app-menu__item app-menu__item--danger" onClick={onDelete}>
                <Trash2 size={15} /> Delete
              </DropdownItem>
            </>
          )}
        </DropdownMenu>
      </Dropdown>
    </div>
  );
};

export default MessageActions;
