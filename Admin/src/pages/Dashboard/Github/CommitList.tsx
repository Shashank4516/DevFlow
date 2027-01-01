import React from "react";
import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";

import { authorOf, splitTitle, type CommitItem } from "./api";
import { Author, CopyButton, Empty } from "./parts";

const dayOf = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Earlier";
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, date.getFullYear() === new Date().getFullYear() ? "EEEE, d MMMM" : "d MMMM yyyy");
};

export const ago = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : formatDistanceToNowStrict(date, { addSuffix: true });
};

interface CommitListProps {
  commits: CommitItem[];
  search: string;
  onOpen: (commit: CommitItem) => void;
}

export const CommitList = ({ commits, search, onOpen }: CommitListProps) => {
  const term = search.trim().toLowerCase();
  const shown = commits.filter(
    c =>
      !term ||
      [c.message, c.title, c.author_name, c.github_login, c.sha].some(text => text?.toLowerCase().includes(term))
  );
  if (shown.length === 0) {
    return commits.length === 0 ? (
      <Empty title="No commits yet">Commits pushed to this branch will show up here.</Empty>
    ) : (
      <Empty title="No matching commits">Try a task ID, a name or part of the message.</Empty>
    );
  }

  const days: { label: string; items: CommitItem[] }[] = [];
  shown.forEach(commit => {
    const label = dayOf(commit.author_date);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(commit);
    else days.push({ label, items: [commit] });
  });

  return (
    <>
      {days.map(day => (
        <section key={`${day.label}-${day.items[0].sha}`}>
          <h2 className="gh-group">
            {day.label}
            <span>{day.items.length}</span>
          </h2>
          <ul>
            {day.items.map(commit => {
              const { task, title } = splitTitle(commit);
              return (
                <li key={commit.sha} className="gh-row">
                  <button type="button" className="gh-row__main" onClick={() => onOpen(commit)}>
                    <Author commit={commit} />
                    {task && <span className="gh-row__id">{task}</span>}
                    <span className="gh-row__title">{title}</span>
                    <span className="gh-row__side gh-row__author">{authorOf(commit)}</span>
                    <time className="gh-row__side gh-row__time" dateTime={commit.author_date}>
                      {ago(commit.author_date)}
                    </time>
                  </button>
                  <CopyButton text={commit.sha} label="Copy the full commit ID">
                    <code>{commit.short_sha}</code>
                  </CopyButton>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
};
