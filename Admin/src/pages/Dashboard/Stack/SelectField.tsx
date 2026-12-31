import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import classnames from "classnames";

export type SelectOption<T extends string | number> = {
  value: T;
  label: string;
  /** Status dot or avatar shown before the label. */
  media?: React.ReactNode;
};

interface SelectFieldProps<T extends string | number> {
  label: string;
  options: SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Placeholder for a search box above the options. Leave out for short lists. */
  searchPlaceholder?: string;
  headerAction?: React.ReactNode;
  help?: string;
}

const GAP = 4;
const EDGE = 8;

/** A labelled dropdown for the board dialogs, after shadcn's Select and Combobox. */
export const SelectField = <T extends string | number>({
  label,
  options,
  value,
  onChange,
  searchPlaceholder,
  headerAction,
  help,
}: SelectFieldProps<T>) => {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // The dialog closes on Escape keyup; this keeps the same key press from closing both.
  const swallowEscape = useRef(false);

  const selected = options.find(option => option.value === value);
  const term = search.trim().toLowerCase();
  const shown = options.filter(option => option.label.toLowerCase().includes(term));

  const open = () => {
    setSearch("");
    setActive(Math.max(0, options.findIndex(option => option.value === value)));
    setIsOpen(true);
  };

  const close = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const choose = (option?: SelectOption<T>) => {
    if (!option) return;
    onChange(option.value);
    close();
  };

  // Fixed, so the dialog's scrolling body can't clip it. Opens upwards when there is no room below.
  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const height = popoverRef.current.offsetHeight;
    const below = window.innerHeight - trigger.bottom - GAP - EDGE;
    const opensUp = height > below && trigger.top > window.innerHeight - trigger.bottom;
    setPosition({
      left: trigger.left,
      width: trigger.width,
      ...(opensUp
        ? { bottom: window.innerHeight - trigger.top + GAP }
        : { top: trigger.bottom + GAP }),
    });
    (searchRef.current ?? listRef.current)?.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onResize = () => setIsOpen(false);
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", onResize);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [isOpen, active]);

  const onPopoverKeyDown = (event: React.KeyboardEvent) => {
    const last = shown.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(Math.max(0, moves[event.key]));
    } else if (event.key === "Enter" || (event.key === " " && !searchPlaceholder)) {
      event.preventDefault();
      choose(shown[active]);
    } else if (event.key === "Escape") {
      swallowEscape.current = true;
      close();
    } else if (event.key === "Tab") {
      event.preventDefault();
      close();
    }
  };

  const activeId = shown[active] ? `${id}-option-${active}` : undefined;

  return (
    <div
      className="tm-modal__field"
      onKeyUp={event => {
        if (event.key === "Escape" && swallowEscape.current) {
          swallowEscape.current = false;
          event.stopPropagation();
        }
      }}
    >
      <div className="tm-modal__label-row">
        <span className="tm-modal__label" id={`${id}-label`}>
          {label}
        </span>
        {headerAction}
      </div>
      <button
        ref={triggerRef}
        type="button"
        id={`${id}-trigger`}
        className="tm-modal__select"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-labelledby={`${id}-label ${id}-trigger`}
        aria-describedby={help ? `${id}-help` : undefined}
        onClick={() => (isOpen ? close() : open())}
        onKeyDown={event => {
          if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            open();
          }
        }}
      >
        {selected?.media}
        <span className="tm-modal__select-text">{selected?.label}</span>
        <i className="bx bx-chevron-down" aria-hidden="true" />
      </button>
      {help && (
        <p className="tm-modal__help" id={`${id}-help`}>
          {help}
        </p>
      )}

      {isOpen && (
        <div
          ref={popoverRef}
          className="tm-modal__popover"
          style={position}
          onKeyDown={onPopoverKeyDown}
        >
          {searchPlaceholder && (
            <div className="tm-modal__search">
              <i className="bx bx-search" aria-hidden="true" />
              <input
                ref={searchRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls={`${id}-list`}
                aria-activedescendant={activeId}
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                autoComplete="off"
                value={search}
                onChange={event => {
                  setSearch(event.target.value);
                  setActive(0);
                }}
              />
            </div>
          )}
          <ul
            ref={listRef}
            id={`${id}-list`}
            className="tm-modal__options"
            role="listbox"
            tabIndex={-1}
            aria-labelledby={`${id}-label`}
            aria-activedescendant={searchPlaceholder ? undefined : activeId}
          >
            {shown.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={option.value === value}
                className={classnames("tm-modal__option", { "is-active": index === active })}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(option)}
              >
                {option.media}
                <span className="tm-modal__select-text">{option.label}</span>
                {option.value === value && <i className="bx bx-check" aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="tm-modal__empty">No results found.</p>}
        </div>
      )}
    </div>
  );
};
