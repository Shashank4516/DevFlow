import React from "react";
import { CornerLeftUp, ExternalLink, File, Folder } from "lucide-react";

import type { ContentItem } from "./api";
import { Empty } from "./parts";

const sizeOf = (bytes: number) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface CodeBrowserProps {
  items: ContentItem[];
  path: string;
  /** Where a file opens on GitHub. */
  fileUrl: (path: string) => string;
  onOpenFolder: (path: string) => void;
}

export const CodeBrowser = ({ items, path, fileUrl, onOpenFolder }: CodeBrowserProps) => {
  const sorted = [...items].sort(
    (a, b) => Number(b.type === "dir") - Number(a.type === "dir") || a.name.localeCompare(b.name)
  );
  if (sorted.length === 0 && !path) {
    return <Empty title="This repository is empty">Files will show up here after the first push.</Empty>;
  }
  return (
    <ul className="gh-tree">
      {path && (
        <li className="gh-row">
          <button
            type="button"
            className="gh-row__main"
            onClick={() => onOpenFolder(path.split("/").slice(0, -1).join("/"))}
          >
            <CornerLeftUp size={16} strokeWidth={1.75} aria-hidden="true" />
            <span className="gh-row__title is-quiet">Parent folder</span>
          </button>
        </li>
      )}
      {sorted.map(item => (
        <li key={item.path} className="gh-row">
          {item.type === "dir" ? (
            <button type="button" className="gh-row__main" onClick={() => onOpenFolder(item.path)}>
              <Folder size={16} strokeWidth={1.75} fill="currentColor" fillOpacity={0.2} aria-hidden="true" />
              <span className="gh-row__title">{item.name}</span>
            </button>
          ) : (
            <a
              className="gh-row__main"
              href={fileUrl(item.path)}
              target="_blank"
              rel="noreferrer"
              title={`Open ${item.name} on GitHub`}
            >
              <File size={16} strokeWidth={1.75} aria-hidden="true" />
              <span className="gh-row__title">{item.name}</span>
              <ExternalLink className="gh-row__hint" size={14} strokeWidth={1.75} aria-hidden="true" />
              <span className="gh-row__side gh-row__time">{sizeOf(item.size)}</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
};
