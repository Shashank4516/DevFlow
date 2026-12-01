import { useSyncExternalStore } from "react";

/**
 * Who is typing where, from the live event stream. Chats are keyed `dm:<friendId>` or
 * `channel:<channelId>`. An entry disappears TYPING_TTL_MS after its last update, so a
 * missed "stopped" (closed tab, lost connection) never leaves "typing…" stuck on screen.
 */
export type TypingPerson = {
  id: string | number;
  firstName: string;
  lastName: string;
  profileImage?: string | null;
};

/** Senders repeat "typing" every 3 s while typing; allow for one late update. */
const TYPING_TTL_MS = 6000;

const chats = new Map<string, Map<string, { person: TypingPerson; timer: number }>>();
const listeners = new Set<() => void>();
/** Snapshots are cached so React only re-renders when a chat's typers change. */
const snapshots = new Map<string, TypingPerson[]>();
const EMPTY: TypingPerson[] = [];

const changed = (key: string) => {
  const people = chats.get(key);
  snapshots.set(key, people && people.size ? Array.from(people.values(), e => e.person) : EMPTY);
  listeners.forEach(fn => fn());
};

export const typingKey = (isChannel: boolean, id: string | number) =>
  `${isChannel ? "channel" : "dm"}:${id}`;

export const setTyping = (key: string, person: TypingPerson) => {
  const people = chats.get(key) || new Map();
  const id = String(person.id);
  window.clearTimeout(people.get(id)?.timer);
  const timer = window.setTimeout(() => clearTyping(key, id), TYPING_TTL_MS);
  people.set(id, { person, timer });
  chats.set(key, people);
  changed(key);
};

export const clearTyping = (key: string, personId: string | number) => {
  const people = chats.get(key);
  const entry = people?.get(String(personId));
  if (!people || !entry) return;
  window.clearTimeout(entry.timer);
  people.delete(String(personId));
  if (!people.size) chats.delete(key);
  changed(key);
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** The people typing in one chat right now (empty when nobody is). */
export const useTyping = (key: string | null): TypingPerson[] =>
  useSyncExternalStore(subscribe, () => (key ? snapshots.get(key) || EMPTY : EMPTY));

/** Short label for a chat list row: "typing…", or "Name is typing…" in a channel. */
export const typingLabel = (people: TypingPerson[], isChannel: boolean) => {
  if (!people.length) return "";
  if (!isChannel) return "typing…";
  const first = people[0].firstName || "Someone";
  return people.length === 1 ? `${first} is typing…` : `${first} and ${people.length - 1} more are typing…`;
};
