export type DiffKind = "hunk" | "add" | "del" | "same";
export interface DiffRow {
  kind: DiffKind;
  before?: number;
  after?: number;
  text: string;
  /** The part of the line that changed, when the rest of it stayed the same. */
  mark?: [number, number];
}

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
    if (line.startsWith("\\")) return { kind: "hunk", text: text.trim() };
    return { kind: "same", before: before++, after: after++, text };
  });
};

/** What differs between two versions of a line, or nothing if they have too little in common. */
const markChange = (del: DiffRow, add: DiffRow) => {
  const a = del.text;
  const b = add.text;
  const shortest = Math.min(a.length, b.length);
  let start = 0;
  while (start < shortest && a[start] === b[start]) start++;
  let end = 0;
  while (end < shortest - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const isWord = (text: string, i: number) => /\w/.test(text[i] ?? "");
  // Whole words only: half of a name lit up is hard to read.
  while (start > 0 && isWord(a, start - 1) && (isWord(a, start) || isWord(b, start))) start--;
  while (end > 0 && isWord(a, a.length - end) && (isWord(a, a.length - end - 1) || isWord(b, b.length - end - 1))) end--;

  const indent = a.length - a.trimStart().length;
  const shared = Math.max(0, start - indent) + end;
  if (shared < Math.max(a.trim().length, b.trim().length) * 0.35) return;
  if (a.length - end > start) del.mark = [start, a.length - end];
  if (b.length - end > start) add.mark = [start, b.length - end];
};

/** Rows next to each other for the side-by-side view: [old, new]. */
export type DiffPair = [DiffRow | undefined, DiffRow | undefined];

/** Lines up removed lines with the ones that replaced them, and marks what changed in each. */
export const pairRows = (rows: DiffRow[]): DiffPair[] => {
  const pairs: DiffPair[] = [];
  let i = 0;
  while (i < rows.length) {
    if (rows[i].kind === "same" || rows[i].kind === "hunk") {
      pairs.push([rows[i], rows[i]]);
      i++;
      continue;
    }
    const dels: DiffRow[] = [];
    const adds: DiffRow[] = [];
    while (rows[i]?.kind === "del") dels.push(rows[i++]);
    while (rows[i]?.kind === "add") adds.push(rows[i++]);
    for (let n = 0; n < Math.max(dels.length, adds.length); n++) {
      if (dels[n] && adds[n]) markChange(dels[n], adds[n]);
      pairs.push([dels[n], adds[n]]);
    }
  }
  return pairs;
};

/* ─── Code colours ────────────────────────────────────────── */

export interface Token {
  text: string;
  type?: "comment" | "string" | "keyword" | "number" | "call";
  isMarked?: boolean;
}

const KEYWORDS = new Set(
  (
    "abstract as async await break case catch class const continue def default delete do elif else enum export extends " +
    "false final finally fn for from func function go if implements import in instanceof interface let match new nil None " +
    "not null of or and package pass private protected public raise readonly return select self static struct super switch " +
    "this throw True False true try type typeof undefined use var void where while with yield"
  ).split(" ")
);

const SLASH = "js jsx ts tsx mjs cjs java kt swift go rs c h cpp cs php scss less css json dart".split(" ");
const HASH = "py rb sh yml yaml toml env dockerfile".split(" ");

/** Reads one line at a time, so it only needs to be right most of the time, never to fail. */
export const tokenize = (text: string, filename: string): Token[] => {
  const extension = (filename.split("/").pop() ?? "").split(".").pop()!.toLowerCase();
  const isSlash = SLASH.includes(extension);
  // Very long lines are generated code, where colours don't help.
  if ((!isSlash && !HASH.includes(extension)) || text.length > 500) return [{ text }];
  // The middle of a block comment.
  if (isSlash && /^\s*\*(\s|\/|$)/.test(text)) return [{ text, type: "comment" }];

  const comment = isSlash ? "\\/\\/.*|\\/\\*.*?(?:\\*\\/|$)" : "#.*";
  const pattern = new RegExp(
    `(${comment})|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|([A-Za-z_$][\\w$]*)|(\\b\\d[\\w.]*)`,
    "g"
  );
  const tokens: Token[] = [];
  let last = 0;
  for (const match of Array.from(text.matchAll(pattern))) {
    const end = match.index! + match[0].length;
    const type: Token["type"] = match[1]
      ? "comment"
      : match[2]
      ? "string"
      : match[4]
      ? "number"
      : KEYWORDS.has(match[0]) && text[match.index! - 1] !== "."
      ? "keyword"
      : text[end] === "("
      ? "call"
      : undefined;
    if (!type) continue;
    if (match.index! > last) tokens.push({ text: text.slice(last, match.index) });
    tokens.push({ text: match[0], type });
    last = end;
  }
  if (last < text.length) tokens.push({ text: text.slice(last) });
  return tokens;
};

/** Cuts the tokens where the marked part starts and ends. */
export const markTokens = (tokens: Token[], mark?: [number, number]): Token[] => {
  if (!mark) return tokens;
  let at = 0;
  return tokens.flatMap(token => {
    const from = at;
    at += token.text.length;
    const start = Math.max(0, Math.min(token.text.length, mark[0] - from));
    const end = Math.max(0, Math.min(token.text.length, mark[1] - from));
    if (start >= end) return [token];
    return [
      { ...token, text: token.text.slice(0, start) },
      { ...token, text: token.text.slice(start, end), isMarked: true },
      { ...token, text: token.text.slice(end) },
    ].filter(part => part.text);
  });
};
