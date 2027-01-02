import React, { useEffect, useMemo, useRef, useState } from "react";
import classnames from "classnames";
import {
  ChevronDown,
  Columns2,
  ExternalLink,
  FileDiff,
  FileMinus2,
  FilePlus2,
  FileSymlink,
  Folder,
  Rows3,
  type LucideIcon,
} from "lucide-react";

import { authorOf, splitTitle, type CommitItem, type CompareData, type CompareFile } from "./api";
import { ago } from "./CommitList";
import { markTokens, pairRows, parsePatch, tokenize, type DiffRow } from "./diff";
import { Author, CopyButton, Empty } from "./parts";

type Layout = "unified" | "split";

const LAYOUT_KEY = "devflow_diff_layout";
/** Files past this many lines start closed, so that a huge comparison still opens quickly. */
const MAX_FILE_ROWS = 500;
const MAX_OPEN_ROWS = 2500;

const STATUS: Record<string, { Icon: LucideIcon; label: string; tone?: string }> = {
  added: { Icon: FilePlus2, label: "Added", tone: "is-add" },
  removed: { Icon: FileMinus2, label: "Deleted", tone: "is-del" },
  renamed: { Icon: FileSymlink, label: "Renamed" },
  copied: { Icon: FileSymlink, label: "Copied" },
};
const statusOf = (file: CompareFile) => STATUS[file.status] ?? { Icon: FileDiff, label: "Modified" };

const splitPath = (path: string) => {
  const cut = path.lastIndexOf("/");
  return { folder: path.slice(0, Math.max(0, cut)), name: path.slice(cut + 1) };
};

const Counts = ({ additions, deletions }: { additions: number; deletions: number }) => (
  <span className="gh-counts">
    {additions > 0 && (
      <span className="is-add" aria-label={`${additions} added`}>
        +{additions}
      </span>
    )}
    {deletions > 0 && (
      <span className="is-del" aria-label={`${deletions} removed`}>
        −{deletions}
      </span>
    )}
  </span>
);

/** Five dots that show how much was added and how much removed. */
const Balance = ({ additions, deletions }: { additions: number; deletions: number }) => {
  const total = additions + deletions;
  if (total === 0) return null;
  let green = Math.round((additions / total) * 5);
  if (additions > 0) green = Math.max(1, green);
  if (deletions > 0) green = Math.min(4, green);
  return (
    <span className="gh-balance" aria-hidden="true">
      {[0, 1, 2, 3, 4].map(i => (
        <i key={i} className={i < green ? "is-add" : "is-del"} />
      ))}
    </span>
  );
};

/* ─── The lines of one file ───────────────────────────────── */

const Code = ({ row, filename }: { row: DiffRow; filename: string }) => (
  <>
    {row.text
      ? markTokens(tokenize(row.text, filename), row.mark).map((token, i) => (
          <span key={i} className={classnames(token.type && `is-${token.type}`, { "is-marked": token.isMarked })}>
            {token.text}
          </span>
        ))
      : " "}
  </>
);

const SIGNS: Partial<Record<DiffRow["kind"], string>> = { add: "+", del: "−" };

const Hunk = ({ text, span }: { text: string; span: number }) => (
  <tr className="is-hunk">
    <td colSpan={span}>
      <span>{text || "⋯"}</span>
    </td>
  </tr>
);

const Side = ({ row, number, filename }: { row?: DiffRow; number?: number; filename: string }) => {
  const kind = row ? `is-${row.kind}` : "is-blank";
  return (
    <>
      <td className={`gh-diff__num ${kind}`}>{number}</td>
      <td className={`gh-diff__code ${kind}`}>
        {row && (
          <>
            <span className="gh-diff__sign">{SIGNS[row.kind] ?? " "}</span>
            <Code row={row} filename={filename} />
          </>
        )}
      </td>
    </>
  );
};

const Lines = ({ file, layout }: { file: CompareFile; layout: Layout }) => {
  const { rows, pairs } = useMemo(() => {
    const all = parsePatch(file.patch);
    // "⋯" stands for the lines skipped between two parts, so the first part doesn't need one.
    const parsed = all[0].kind === "hunk" && !all[0].text ? all.slice(1) : all;
    // Pairing also marks the words that changed, which both layouts show.
    return { rows: parsed, pairs: pairRows(parsed) };
  }, [file.patch]);

  return (
    <div className="gh-diff__scroll" tabIndex={0} role="region" aria-label={`Changed lines in ${file.filename}`}>
      <table className={`is-${layout}`}>
        {layout === "split" && (
          <colgroup>
            <col className="gh-diff__numcol" />
            <col />
            <col className="gh-diff__numcol" />
            <col />
          </colgroup>
        )}
        <tbody>
          {layout === "split"
            ? pairs.map(([before, after], i) =>
                before?.kind === "hunk" ? (
                  <Hunk key={i} text={before.text} span={4} />
                ) : (
                  <tr key={i}>
                    <Side row={before} number={before?.before} filename={file.filename} />
                    <Side row={after} number={after?.after} filename={file.filename} />
                  </tr>
                )
              )
            : rows.map((row, i) =>
                row.kind === "hunk" ? (
                  <Hunk key={i} text={row.text} span={3} />
                ) : (
                  <tr key={i}>
                    <td className={`gh-diff__num is-${row.kind}`}>{row.before}</td>
                    <td className={`gh-diff__num is-${row.kind}`}>{row.after}</td>
                    <td className={`gh-diff__code is-${row.kind}`}>
                      <span className="gh-diff__sign">{SIGNS[row.kind] ?? " "}</span>
                      <Code row={row} filename={file.filename} />
                    </td>
                  </tr>
                )
              )}
        </tbody>
      </table>
    </div>
  );
};

interface FileCardProps {
  file: CompareFile;
  layout: Layout;
  isOpen: boolean;
  onToggle: () => void;
}

const FileCard = ({ file, layout, isOpen, onToggle }: FileCardProps) => {
  const { folder, name } = splitPath(file.filename);
  const isMoved = !!file.previous_filename && file.previous_filename !== file.filename;
  return (
    <article className="gh-diff" aria-label={file.filename} data-file={file.filename}>
      <header className="gh-diff__head">
        <button type="button" className="gh-diff__toggle" aria-expanded={isOpen} title={file.filename} onClick={onToggle}>
          <ChevronDown size={15} strokeWidth={1.75} aria-hidden="true" />
          <span className="gh-diff__name">{name}</span>
          <span className="gh-diff__folder">{isMoved ? `from ${file.previous_filename}` : folder}</span>
        </button>
        <Counts additions={file.additions} deletions={file.deletions} />
        <CopyButton text={file.filename} label="Copy file path" />
        {/^https:\/\//.test(file.blob_url) && (
          <a
            className="gh-icon-btn"
            href={file.blob_url}
            target="_blank"
            rel="noreferrer"
            aria-label="Open file on GitHub"
            title="Open file on GitHub"
          >
            <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
          </a>
        )}
      </header>
      {isOpen &&
        (file.patch ? (
          <Lines file={file} layout={layout} />
        ) : (
          <p className="gh-diff__none">No preview. This file is binary, only renamed, or too large to show here.</p>
        ))}
    </article>
  );
};

/* ─── The comparison ──────────────────────────────────────── */

/** Files in the order they are shown: folder by folder. */
const groupByFolder = (files: CompareFile[]) => {
  const folders = new Map<string, CompareFile[]>();
  files.forEach(file => {
    const { folder } = splitPath(file.filename);
    folders.set(folder, [...(folders.get(folder) ?? []), file]);
  });
  return Array.from(folders, ([folder, items]) => ({ folder, items }));
};

const closedAtFirst = (files: CompareFile[]) => {
  let shown = 0;
  const closed = new Set<string>();
  files.forEach(file => {
    const rows = file.patch ? file.patch.split("\n").length : 0;
    if (rows > MAX_FILE_ROWS || shown + rows > MAX_OPEN_ROWS) closed.add(file.filename);
    else shown += rows;
  });
  return closed;
};

interface ChangesProps {
  data: CompareData;
  /** Set when the comparison is exactly what one commit changed. */
  commit?: CommitItem;
}

/** Give it a key per comparison: which files are open is worked out once. */
export const Changes = ({ data, commit }: ChangesProps) => {
  const folders = useMemo(() => groupByFolder(data.files), [data.files]);
  const files = useMemo(() => folders.flatMap(f => f.items), [folders]);
  const [closed, setClosed] = useState(() => closedAtFirst(files));
  const [active, setActive] = useState(files[0]?.filename ?? "");
  const [layout, setLayout] = useState<Layout>(() =>
    localStorage.getItem(LAYOUT_KEY) === "split" ? "split" : "unified"
  );
  const paneRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);
  // While a click scrolls to its file, the files passed on the way aren't "current".
  const jumpUntil = useRef(0);

  useEffect(() => localStorage.setItem(LAYOUT_KEY, layout), [layout]);

  const cards = () => Array.from(cardsRef.current?.children ?? []) as HTMLElement[];

  const onScroll = () => {
    if (Date.now() < jumpUntil.current || !paneRef.current) return;
    const edge = paneRef.current.getBoundingClientRect().top + 80;
    const passed = cards().filter(card => card.getBoundingClientRect().top <= edge);
    setActive((passed[passed.length - 1] ?? cards()[0])?.dataset.file ?? "");
  };

  const jumpTo = (filename: string) => {
    setActive(filename);
    setClosed(prev => new Set(Array.from(prev).filter(name => name !== filename)));
    jumpUntil.current = Date.now() + 700;
    const isCalm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cards()
      .find(card => card.dataset.file === filename)
      ?.scrollIntoView({ block: "start", behavior: isCalm ? "auto" : "smooth" });
  };

  const toggle = (filename: string) =>
    setClosed(prev => {
      const next = new Set(prev);
      if (!next.delete(filename)) next.add(filename);
      return next;
    });

  const additions = files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = files.reduce((sum, f) => sum + f.deletions, 0);
  const title = commit && splitTitle(commit);
  const body = commit?.message.split("\n").slice(1).join("\n").trim();

  return (
    <div className="gh-changes">
      <header className="gh-changes__head">
        {commit && <Author commit={commit} />}
        <div className="gh-changes__about">
          <h2>{title ? title.title : `${data.total_commits} ${data.total_commits === 1 ? "commit" : "commits"} compared`}</h2>
          <div className="gh-changes__meta">
            {commit && (
              <>
                {title?.task && <span className="gh-changes__task">{title.task}</span>}
                <span>{authorOf(commit)}</span>
                <span>{ago(commit.author_date)}</span>
              </>
            )}
            <span>
              {files.length} {files.length === 1 ? "file" : "files"} changed
            </span>
          </div>
          {body && <p className="gh-changes__body">{body}</p>}
        </div>
        <div className="gh-changes__side">
          <Counts additions={additions} deletions={deletions} />
          <Balance additions={additions} deletions={deletions} />
          <div className="gh-layout" role="group" aria-label="Layout">
            {(
              [
                ["unified", "Unified", Rows3],
                ["split", "Side by side", Columns2],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={layout === key}
                aria-label={label}
                title={label}
                onClick={() => setLayout(key)}
              >
                <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </header>

      {files.length > 0 ? (
        <div className="gh-changes__split">
          <nav className="gh-files" aria-label="Changed files">
            {folders.map(({ folder, items }) => (
              <section key={folder}>
                {folder && (
                  <h3 title={folder}>
                    <Folder size={13} strokeWidth={1.75} aria-hidden="true" />
                    {/* The end of the path says the most, so a long one is cut at the start. */}
                    <span>
                      <bdi>{folder}</bdi>
                    </span>
                  </h3>
                )}
                <ul>
                  {items.map(file => {
                    const { Icon, label, tone } = statusOf(file);
                    return (
                      <li key={file.filename}>
                        <button
                          type="button"
                          aria-current={file.filename === active}
                          title={`${label}: ${file.filename}`}
                          onClick={() => jumpTo(file.filename)}
                        >
                          <Icon size={15} strokeWidth={1.75} className={tone} aria-label={label} />
                          <span className="gh-files__name">{splitPath(file.filename).name}</span>
                          <Counts additions={file.additions} deletions={file.deletions} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </nav>
          <div className="gh-pane" ref={paneRef} onScroll={onScroll}>
            <div className="gh-pane__cards" ref={cardsRef}>
              {files.map(file => (
                <FileCard
                  key={file.filename}
                  file={file}
                  layout={layout}
                  isOpen={!closed.has(file.filename)}
                  onToggle={() => toggle(file.filename)}
                />
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Empty title="No changes">These two commits have the same files.</Empty>
      )}
    </div>
  );
};
