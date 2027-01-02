import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import classnames from "classnames";

export type SelectOption<T extends string | number> = {
  value: T;
  label: string;
  /** Status dot or avatar shown before the label. */
  media?: React.ReactNode;
};

interface PillSelectProps<T extends string | number> {
  label: string;
  options: SelectOption<T>[];
  value?: T;
  /** Several can be picked: each choice is toggled through onChange, and the list stays open. */
  values?: T[];
  onChange: (value: T) => void;
  /** What the pill shows instead of the chosen option. */
  trigger?: React.ReactNode;
  /** Placeholder for a search box above the options. Leave out for short lists. */
  searchPlaceholder?: string;
  /** Lets a search that is not in the list be added as a new option, up to this many letters. */
  createMaxLength?: number;
  menuWidth?: number;
}

/** On a touch screen, focusing the search box would open the keyboard over the list. */
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

const GAP = 4;
const EDGE = 8;

/** A small pill that opens a dropdown, after shadcn's Select and Combobox. */
export const PillSelect = <T extends string | number>({
  label,
  options,
  value,
  values,
  onChange,
  trigger,
  searchPlaceholder,
  createMaxLength,
  menuWidth = 232,
}: PillSelectProps<T>) => {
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
  const isChosen = (option: SelectOption<T>) => (values ? values.includes(option.value) : option.value === value);
  const term = search.trim().toLowerCase();
  const shown = options.filter(option => option.label.toLowerCase().includes(term));
  if (createMaxLength && term && !options.some(option => option.label.toLowerCase() === term)) {
    shown.push({ value: search.trim() as T, label: `Create “${search.trim()}”`, media: <i className="bx bx-plus" aria-hidden="true" /> });
  }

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
    if (!values) {
      close();
    } else if (term) {
      // Ready to look for the next one.
      setSearch("");
      setActive(0);
      searchRef.current?.focus();
    }
  };

  // Fixed, so the dialog's scrolling body can't clip it. Opens upwards when there is no room below.
  useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current || !popoverRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const height = popoverRef.current.offsetHeight;
    const below = window.innerHeight - trigger.bottom - GAP - EDGE;
    const opensUp = height > below && trigger.top > window.innerHeight - trigger.bottom;
    setPosition({
      left: Math.max(EDGE, Math.min(trigger.left, window.innerWidth - menuWidth - EDGE)),
      width: menuWidth,
      ...(opensUp
        ? { bottom: window.innerHeight - trigger.top + GAP }
        : { top: trigger.bottom + GAP }),
    });
    ((!isTouch() && searchRef.current) || listRef.current)?.focus({ preventScroll: true });
    // Picking several can resize the dialog and move the pill, so the list follows it.
  }, [isOpen, menuWidth, values?.length]);

  useEffect(() => {
    if (!isOpen) return;
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      // The phone moves the page to make room for the keyboard: not a reason to close the search.
      if (event.type === "scroll" && isTouch() && document.activeElement === searchRef.current) return;
      setIsOpen(false);
    };
    const { innerWidth } = window;
    const onResize = () => {
      // Only the height changed: the phone's keyboard opened or closed.
      if (isTouch() && window.innerWidth === innerWidth) return;
      setIsOpen(false);
    };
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
      className="tm-modal__pill-wrap"
      onKeyUp={event => {
        if (event.key === "Escape" && swallowEscape.current) {
          swallowEscape.current = false;
          event.stopPropagation();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="tm-modal__pill"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={values ? `${label}: ${values.length} selected` : `${label}: ${selected?.label ?? ""}`}
        onClick={() => (isOpen ? close() : open())}
        onKeyDown={event => {
          if (!isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            open();
          }
        }}
      >
        {trigger ?? (
          <>
            {selected?.media}
            <span className="tm-modal__select-text">{selected?.label}</span>
          </>
        )}
      </button>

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
                maxLength={createMaxLength}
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
            aria-multiselectable={!!values}
            aria-label={label}
            aria-activedescendant={searchPlaceholder ? undefined : activeId}
          >
            {shown.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={isChosen(option)}
                className={classnames("tm-modal__option", { "is-active": index === active })}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(option)}
              >
                {option.media}
                <span className="tm-modal__select-text">{option.label}</span>
                {isChosen(option) && <i className="bx bx-check" aria-hidden="true" />}
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="tm-modal__empty">No results found.</p>}
        </div>
      )}
    </div>
  );
};
