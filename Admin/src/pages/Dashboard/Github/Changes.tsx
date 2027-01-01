import React, { useEffect, useMemo, useState } from "react";
import classnames from "classnames";
import { ExternalLink } from "lucide-react";

import { authorOf, splitTitle, type CommitItem, type CompareData, type CompareFile } from "./api";
import { ago } from "./CommitList";
import { Author, CopyButton, Empty } from "./parts";

type DiffRow = { kind: "hunk" | "add" | "del" | "same"; before?: number; after?: number; text: string };

/** A unified patch as rows that carry their real line numbers in the old and new file. */
export const parsePatch = (patch: string): DiffRow[] => {
  let before = 0;
  let after = 0;
  return patch.split("\n").map((line): DiffRow => {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(line);
    if (hunk) {
      before = Number(hunk[1]);
      after = Number(hunk[2]);
      return { kind: "hunk", text: hunk[3] };
    }
    const text = line.slice(1);
    if (line.startsWith("+")) return { kind: "add", after: after++, text };
    if (line.startsWith("-")) return { kind: "del", before: before++, text };
    // "\ No newline at end of file" is a remark, not a line of the file.
    if (line.startsWith("\\")) return { kind: "hunk", text };
    return { kind: "same", before: before++, after: after++, text };
  });
};

const STATUS: Record<string, { letter: string; label: string; tone?: string }> = {
  added: { letter: "A", label: "Added", tone: "is-add" },
  removed: { letter: "D", label: "Deleted", tone: "is-del" },
  renamed: { letter: "R", label: "Renamed" },
  copied: { letter: "C", label: "Copied" },
};

const Counts = ({ additions, deletions }: { additions: number; deletions: number }) => (
  <span className="gh-counts">
    <span className="is-add" aria-label={`${additions} added`}>
      +{additions}
    </span>
    <span className="is-del" aria-label={`${deletions} removed`}>
      −{deletions}
    </span>
  </span>
);

const Diff = ({ file }: { file: CompareFile }) => {
  const rows = useMemo(() => (file.patch ? parsePatch(file.patch) : []), [file.patch]);
  const hasLink = /^https:\/\//.test(file.blob_url);
  return (
    <article className="gh-diff" aria-label={file.filename}>
      <header className="gh-diff__head">
        <span className="gh-diff__name" title={file.filename}>
          {file.previous_filename && file.previous_filename !== file.filename && (
            <span>{file.previous_filename} → </span>
          )}
          {file.filename}
        </span>
        <Counts additions={file.additions} deletions={file.deletions} />
        <CopyButton text={file.filename} label="Copy file path" />
        {hasLink && (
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
      {rows.length > 0 ? (
        <div className="gh-diff__scroll" tabIndex={0} role="region" aria-label="Changed lines">
          <table>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i} className={`is-${row.kind}`}>
                  <td className="gh-diff__num">{row.before}</td>
                  <td className="gh-diff__num">{row.after}</td>
                  <td className="gh-diff__sign">{row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""}</td>
                  <td className="gh-diff__code">{row.text || (row.kind === "hunk" ? "⋯" : " ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No preview">This file is binary, only renamed, or too large to show here.</Empty>
      )}
    </article>
  );
};

interface ChangesProps {
  data: CompareData;
  /** Set when the comparison is exactly what one commit changed. */
  commit?: CommitItem;
}

export const Changes = ({ data, commit }: ChangesProps) => {
  const [openFile, setOpenFile] = useState("");
  useEffect(() => setOpenFile(""), [data]);
  const file = data.files.find(f => f.filename === openFile) ?? data.files[0];
  const additions = data.files.reduce((sum, f) => sum + f.additions, 0);
  const deletions = data.files.reduce((sum, f) => sum + f.deletions, 0);
  const title = commit && splitTitle(commit);
  const body = commit?.message.split("\n").slice(1).join("\n").trim();

  return (
    <div className="gh-changes">
      <header className="gh-changes__head">
        <h2>
          {title?.task && <span>{title.task}</span>}
          {title ? title.title : `${data.total_commits} ${data.total_commits === 1 ? "commit" : "commits"} compared`}
        </h2>
        {body && <p className="gh-changes__body">{body}</p>}
        <div className="gh-changes__meta">
          {commit && (
            <>
              <Author commit={commit} />
              <span>
                {authorOf(commit)} committed {ago(commit.author_date)}
              </span>
            </>
          )}
          <span>
            {data.files.length} {data.files.length === 1 ? "file" : "files"} changed
          </span>
          <Counts additions={additions} deletions={deletions} />
        </div>
      </header>
      {file ? (
        <div className="gh-changes__split">
          <ul className="gh-files" aria-label="Changed files">
            {data.files.map(f => {
              const parts = f.filename.split("/");
              const name = parts.pop();
              const status = STATUS[f.status] ?? { letter: "M", label: "Modified" };
              return (
                <li key={f.filename}>
                  <button
                    type="button"
                    aria-current={f === file}
                    className={classnames({ "is-active": f === file })}
                    title={f.filename}
                    onClick={() => setOpenFile(f.filename)}
                  >
                    <span className={classnames("gh-files__status", status.tone)} title={status.label}>
                      {status.letter}
                    </span>
                    <span className="gh-files__name">
                      {name}
                      {parts.length > 0 && <small>{parts.join("/")}</small>}
                    </span>
                    <Counts additions={f.additions} deletions={f.deletions} />
                  </button>
                </li>
              );
            })}
          </ul>
          <Diff key={file.filename} file={file} />
        </div>
      ) : (
        <Empty title="No changes">These two commits have the same files.</Empty>
      )}
    </div>
  );
};
