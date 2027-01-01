import React, { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

import { authorOf, type CommitItem } from "./api";

const initialsOf = (name: string) =>
  name
    .split(/[\s\-_.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join("") || "?";

/** The author's GitHub photo over their initials, which stay if the photo can't load. */
export const Author = ({ commit }: { commit: CommitItem }) => (
  <span className="gh-avatar" aria-hidden="true">
    {initialsOf(authorOf(commit))}
    {commit.avatar_url && (
      <img
        src={commit.avatar_url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={e => {
          e.currentTarget.style.display = "none";
        }}
      />
    )}
  </span>
);

export const CopyButton = ({ text, label, children }: { text: string; label: string; children?: React.ReactNode }) => {
  const [isCopied, setIsCopied] = useState(false);
  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = window.setTimeout(() => setIsCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [isCopied]);
  return (
    <button
      type="button"
      className="gh-icon-btn"
      aria-label={isCopied ? "Copied" : label}
      title={isCopied ? "Copied" : label}
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => setIsCopied(true), () => {});
      }}
    >
      {children}
      {isCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
};

export const Empty = ({ title, children }: { title: string; children?: React.ReactNode }) => (
  <div className="gh-empty">
    <strong>{title}</strong>
    {children}
  </div>
);

export const Failed = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <div className="gh-empty" role="alert">
    <strong>{message}</strong>
    <button type="button" className="tm-tool-btn" onClick={onRetry}>
      Try again
    </button>
  </div>
);

export const Skeleton = ({ rows = 6 }: { rows?: number }) => (
  <div className="gh-skeleton" role="status" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <span key={i} style={{ width: `${[62, 48, 71, 55, 66, 43][i % 6]}%` }} />
    ))}
  </div>
);
