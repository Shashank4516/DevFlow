import React, { useEffect, useState } from "react";
import { Dropdown, DropdownItem, DropdownMenu, DropdownToggle } from "reactstrap";
import { Check, Copy, CornerUpLeft, Ellipsis, Forward, Pin, PinOff, Trash2 } from "lucide-react";

import { copyText } from "../../../helpers/copyText";
import { showErrorNotification, showSuccessNotification } from "../../../helpers/notifications";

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

  // The button turns into a tick. The menu closes when used, so there a popup says it instead.
  const onCopy = async (isFromMenu: boolean) => {
    if (!(await copyText(text || ""))) showErrorNotification("Your browser did not allow copying.");
    else if (isFromMenu) showSuccessNotification("Message copied");
    else setIsCopied(true);
  };
  const pinLabel = isPinned ? "Unpin" : "Pin";
  const PinIcon = isPinned ? PinOff : Pin;

  return (
    <div className="om-msg__actions" role="group" aria-label="Message actions">
      <button type="button" className="is-quick" onClick={onReply} data-tip="Reply" aria-label="Reply">
        <CornerUpLeft size={16} />
      </button>
      {text && (
        <button
          type="button"
          className={isCopied ? "is-quick is-done" : "is-quick"}
          onClick={() => onCopy(false)}
          data-tip={isCopied ? "Copied" : "Copy"}
          aria-label={isCopied ? "Copied" : "Copy text"}
        >
          {isCopied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      )}
      <button type="button" className="is-quick" onClick={onTogglePin} data-tip={pinLabel} aria-label={pinLabel}>
        <PinIcon size={16} />
      </button>
      <Dropdown isOpen={isOpen} toggle={() => setIsOpen(open => !open)}>
        <DropdownToggle tag="button" type="button" data-tip="More" aria-label="More message options">
          <Ellipsis size={16} />
        </DropdownToggle>
        <DropdownMenu end className="app-menu">
          <DropdownItem className="app-menu__item" onClick={onReply}>
            <CornerUpLeft size={15} /> Reply
          </DropdownItem>
          {text && (
            <DropdownItem className="app-menu__item" onClick={() => onCopy(true)}>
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
