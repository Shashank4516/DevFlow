import React from "react";
import { CircleCheck, CircleDashed, Plus, Tag, UserRound } from "lucide-react";

import type { StackTaskComment, StackTaskEvent } from "../../../api";
import { shortTime } from "../../../helpers/shortTime";
import { StatusIcon } from "./StatusIcon";

export type TimelineItem = ({ kind: "comment" } & StackTaskComment) | ({ kind: "event" } & StackTaskEvent);

/** Changes this close together, by one person, read as one. */
export const CLOSE_MS = 5 * 60 * 1000;

const STATUS_LABELS: Record<string, string> = {
  todo: "To Do",
  inprogress: "In Progress",
  review: "Review",
  complete: "Complete",
};

/** Two changes in a row as one, null if the second undid the first, undefined if they don't belong together. */
const merge = (a: StackTaskEvent, b: StackTaskEvent): StackTaskEvent | null | undefined => {
  if (a.type !== b.type || a.actor?.user_id !== b.actor?.user_id || !!a.data.github !== !!b.data.github) return undefined;
  if (new Date(b.created_at).getTime() - new Date(a.created_at).getTime() > CLOSE_MS) return undefined;
  switch (b.type) {
    case "moved":
      return a.data.from === b.data.to ? null : { ...b, data: { ...b.data, from: a.data.from } };
    case "assigned":
      return b;
    case "labels": {
      const without = (labels: string[] = [], undone: string[] = []) => labels.filter(l => !undone.includes(l));
      const added = [...without(a.data.added, b.data.removed), ...without(b.data.added, a.data.removed)];
      const removed = [...without(a.data.removed, b.data.added), ...without(b.data.removed, a.data.added)];
      return added.length || removed.length ? { ...b, data: { added, removed } } : null;
    }
    case "subtask":
      return a.data.text === b.data.text && a.data.done !== b.data.done ? null : undefined;
    default:
      return undefined;
  }
};

/** Comments and changes in the order they happened, starting with the task's creation. */
export const buildTimeline = (comments: StackTaskComment[], events: StackTaskEvent[]): TimelineItem[] => {
  const startsIt = (item: TimelineItem) => item.kind === "event" && item.type === "created";
  const items: TimelineItem[] = [
    ...events.map(event => ({ kind: "event" as const, ...event })),
    ...comments.map(comment => ({ kind: "comment" as const, ...comment })),
  ].sort(
    (a, b) =>
      Number(startsIt(b)) - Number(startsIt(a)) ||
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const timeline: TimelineItem[] = [];
  items.forEach(item => {
    const last = timeline[timeline.length - 1];
    const merged = item.kind === "event" && last?.kind === "event" ? merge(last, item) : undefined;
    if (merged === undefined) {
      timeline.push(item);
      return;
    }
    timeline.pop();
    if (merged) timeline.push({ kind: "event", ...merged });
  });
  return timeline;
};

const iconOf = ({ type, data }: StackTaskEvent) => {
  switch (type) {
    case "moved":
      return <StatusIcon status={data.to ?? "todo"} size={16} isStill />;
    case "assigned":
      return <UserRound size={14} />;
    case "labels":
      return <Tag size={14} />;
    case "subtask":
      return data.done ? <CircleCheck size={14} /> : <CircleDashed size={14} />;
    default:
      return <Plus size={14} />;
  }
};

const labelList = (labels: string[]) => (
  <>
    {labels.length > 1 ? "labels " : "label "}
    <b>{labels.join(", ")}</b>
  </>
);

const describe = ({ type, data, actor }: StackTaskEvent, myUserId: number | null) => {
  switch (type) {
    case "created":
      return "created this task";
    case "moved":
      return (
        <>
          moved this to <b>{STATUS_LABELS[data.to ?? ""] ?? data.to}</b>
        </>
      );
    case "assigned":
      if (data.userId == null) return "removed the assignee";
      if (data.userId === actor?.user_id) return "took this task";
      return (
        <>
          assigned this to <b>{data.userId === myUserId ? "you" : data.name}</b>
        </>
      );
    case "labels":
      return (
        <>
          {!!data.added?.length && <>added the {labelList(data.added)}</>}
          {!!data.added?.length && !!data.removed?.length && " and "}
          {!!data.removed?.length && <>removed the {labelList(data.removed)}</>}
        </>
      );
    case "subtask":
      return (
        <>
          {data.done ? "completed" : "reopened"} <b>{data.text}</b>
        </>
      );
    default:
      return "updated this task";
  }
};

/** One line of history: "Rohan moved this to Review · 2h". */
export const TaskEvent = ({ event, myUserId }: { event: StackTaskEvent; myUserId: number | null }) => {
  const { actor, type, data, created_at } = event;
  const who = actor ? (actor.user_id === myUserId ? "You" : actor.firstName || actor.name) : data.github ? "GitHub" : null;
  return (
    <li className="tm-event">
      <span className="tm-event__icon" aria-hidden="true">
        {iconOf(event)}
      </span>
      <p>
        {!who && type === "created" ? (
          "Task created"
        ) : (
          <>
            <b>{who ?? "Someone"}</b> {describe(event, myUserId)}
          </>
        )}
        <time dateTime={created_at} title={new Date(created_at).toLocaleString()}>
          {shortTime(created_at)}
        </time>
      </p>
    </li>
  );
};
