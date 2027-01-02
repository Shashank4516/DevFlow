import React, { useEffect, useRef, useState } from "react";
import { MessageSquareText, Plus, Search, UserCheck, X } from "lucide-react";

export interface PhoneColumn<K extends string> {
  id: K;
  label: string;
  count: number | null;
  cards: React.ReactNode;
}

interface PhoneBoardProps<K extends string> {
  columns: PhoneColumn<K>[];
  search: string;
  onSearchChange: (value: string) => void;
  onlyMine: boolean;
  onToggleMine: () => void;
  onAddTask: (columnId: K) => void;
  /** Comments from others since they were last looked at. */
  newComments: number;
  onShowComments: () => void;
}

/** The board on a phone: one column at a time. Swipe to the next one, or tap its tab. */
export const PhoneBoard = <K extends string>({
  columns,
  search,
  onSearchChange,
  onlyMine,
  onToggleMine,
  onAddTask,
  newComments,
  onShowComments,
}: PhoneBoardProps<K>) => {
  const [current, setCurrent] = useState(0);
  const pagesRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  // The column a tap is scrolling to, so that the tabs in between don't light up on the way.
  const targetRef = useRef<number | null>(null);

  const goTo = (index: number) => {
    const pages = pagesRef.current;
    if (!pages) return;
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    targetRef.current = index;
    setCurrent(index);
    pages.scrollTo({ left: index * pages.clientWidth, behavior: isCalm ? "auto" : "smooth" });
  };

  const onScroll = () => {
    const pages = pagesRef.current;
    if (!pages?.clientWidth) return;
    const index = Math.round(pages.scrollLeft / pages.clientWidth);
    if (targetRef.current != null) {
      if (index === targetRef.current) targetRef.current = null;
      return;
    }
    setCurrent(index);
  };

  // Turning the phone changes the width of a page: stay on the same column.
  const currentRef = useRef(current);
  currentRef.current = current;
  useEffect(() => {
    const pages = pagesRef.current;
    if (!pages) return undefined;
    const observer = new ResizeObserver(() => {
      pages.scrollLeft = currentRef.current * pages.clientWidth;
    });
    observer.observe(pages);
    return () => observer.disconnect();
  }, []);

  // Narrow phones: bring the current tab into view, without moving the page itself.
  useEffect(() => {
    const tabs = tabsRef.current;
    const tab = tabs?.children[current] as HTMLElement | undefined;
    if (!tabs || !tab) return;
    tabs.scrollTo({ left: tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [current]);

  return (
    <>
      <div className="om-chats__tools">
        <label className="om-chats__search">
          <Search size={14} aria-hidden />
          <span className="visually-hidden">Search tasks</span>
          <input
            type="search"
            placeholder="Search tasks…"
            value={search}
            onChange={event => onSearchChange(event.target.value)}
            autoComplete="off"
          />
          {search && (
            <button type="button" onClick={() => onSearchChange("")} aria-label="Clear search">
              <X size={14} />
            </button>
          )}
        </label>
        <button
          type="button"
          className={onlyMine ? "om-head-btn is-active" : "om-head-btn"}
          aria-pressed={onlyMine}
          aria-label="Show only my tasks"
          title="My tasks"
          onClick={onToggleMine}
        >
          <UserCheck size={18} aria-hidden />
        </button>
        <button
          type="button"
          className="om-head-btn tm-talk-btn"
          aria-label={newComments ? `Comments, ${newComments} new` : "Comments"}
          title="Comments"
          onClick={onShowComments}
        >
          <MessageSquareText size={18} aria-hidden />
          {newComments > 0 && <i aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="om-head-btn tm-phone__new"
          aria-label={`New task in ${columns[current].label}`}
          title="New task"
          onClick={() => onAddTask(columns[current].id)}
        >
          <Plus size={18} aria-hidden />
        </button>
      </div>

      <div className="om-chats__bar">
        <div ref={tabsRef} className="om-chats__tabs tm-phone__tabs" role="group" aria-label="Show column">
          {columns.map(({ id, label, count }, index) => (
            <button key={id} type="button" aria-pressed={index === current} onClick={() => goTo(index)}>
              {label}
              {count != null && <span>{count}</span>}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={pagesRef}
        className="tm-phone__pages"
        onScroll={onScroll}
        onPointerDown={() => {
          targetRef.current = null;
        }}
      >
        {columns.map(({ id, label, cards }) => (
          <section key={id} className="tm-phone__page" aria-label={label}>
            {cards}
          </section>
        ))}
      </div>
    </>
  );
};
