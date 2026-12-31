import { ValidationError } from "@/lib/errors";
import type { IdeaKind, Permission } from "@/lib/marketing/content-rules";
import { cleanIdea, type IdeaFields, sameIdeaKey } from "@/lib/marketing/idea-rules";

/**
 * Bringing in a list of ideas (MKT26): text separated by commas, semicolons or
 * tabs, a table as an AI writes one, or JSON. Browser-safe: the screen reads
 * the list, and the server checks each idea again.
 */

/** How many the server takes at once. */
export const MAX_IDEAS_AT_ONCE = 500;

/** `extra`: it has more columns than the headings, so which is which is a guess. */
export type IdeaTable = { headings: string[]; rows: Array<{ row: number; cells: string[]; extra: boolean }> };

type Column = { key: string; label: string; names: readonly string[] };
const TAGS: Column = { key: "tags", label: "Tags", names: ["tags", "tag", "labels", "keywords"] };
const NOTE: Column = { key: "note", label: "Notes", names: ["notes", "note", "comments", "comment"] };
const USED: Column = { key: "usedBefore", label: "Already posted", names: ["posted", "used", "used before", "already posted", "already used", "done"] };
const LINK: Column = { key: "link", label: "Link", names: ["link", "url", "post link", "post url", "permalink", "web address"] };

/** What each kind's columns can go into; the first is the one it can't do without (a save can have a link or caption instead). */
export const IDEA_COLUMNS: Record<IdeaKind, readonly Column[]> = {
  hook: [
    { key: "body", label: "Hook", names: ["hook", "hooks", "hook text", "opening line", "opening", "body", "text", "line"] },
    { key: "category", label: "Category", names: ["category", "theme", "topic", "angle", "group", "pillar"] },
    { key: "suits", label: "What it suits", names: ["format", "formats", "suits", "what it suits", "post type", "content type", "type", "best for"] },
    { key: "slides", label: "Slides", names: ["slides", "slide", "slide text", "carousel slides"] },
    { key: "caption", label: "Caption", names: ["caption", "captions", "post caption"] },
    TAGS,
    LINK,
    NOTE,
    USED,
  ],
  words: [
    { key: "body", label: "What they said", names: ["quote", "quotes", "customer quote", "exact quote", "verbatim", "verbatim quote", "words", "customer words", "exact words", "what they said", "review", "review text", "testimonial", "body", "text"] },
    { key: "saidBy", label: "Who", names: ["who", "who said it", "said by", "name", "customer", "customer name", "reviewer", "author", "from"] },
    { key: "source", label: "Where", names: ["where", "source", "where from", "platform", "channel", "said where"] },
    { key: "category", label: "Worry or wish", names: ["worry or wish", "worry", "wish", "worry wish", "speaks to", "what it speaks to", "theme", "category", "topic", "need"] },
    { key: "product", label: "Product", names: ["product", "products", "product or metal", "product metal", "item", "piece"] },
    { key: "metal", label: "Metal", names: ["metal", "material"] },
    { key: "permission", label: "Permission", names: ["permission", "permissions", "consent", "can share", "ok to share", "okay to share"] },
    TAGS,
    LINK,
    NOTE,
    USED,
  ],
  save: [
    { key: "body", label: "Words on it", names: ["words on screen", "on screen words", "on screen text", "onscreen text", "text on screen", "screen text", "words", "words on it", "hook", "body", "text"] },
    LINK,
    { key: "saidBy", label: "Account", names: ["account", "account name", "username", "user", "creator", "handle", "profile", "said by", "posted by", "by"] },
    { key: "caption", label: "Caption", names: ["caption", "captions", "post caption", "description"] },
    { key: "suits", label: "Type", names: ["type", "post type", "format", "media type", "content type", "suits"] },
    { key: "category", label: "Collection", names: ["collection", "collections", "saved collection", "folder", "board", "category"] },
    { key: "why", label: "Why it works", names: ["why it works", "why", "why it worked"] },
    { key: "borrow", label: "What to borrow", names: ["what to borrow", "borrow", "what to copy", "what i can copy", "takeaway"] },
    { key: "ours", label: "Our version", names: ["our version", "my version", "ours", "our take", "my take"] },
    { key: "source", label: "Where", names: ["source", "platform", "where"] },
    TAGS,
    NOTE,
    USED,
  ],
};

/** Which column each field comes from, by position. */
export type IdeaMapping = Record<string, number>;

const plainName = (heading: string) =>
  heading
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Matches headings to fields by their common names, each heading once. */
export function matchColumns(kind: IdeaKind, headings: readonly string[]): IdeaMapping {
  const names = headings.map(plainName);
  const mapping: IdeaMapping = {};
  const taken = new Set<number>();
  for (const column of IDEA_COLUMNS[kind]) {
    const at = column.names.map((name) => names.findIndex((heading, index) => heading === name && !taken.has(index))).find((index) => index >= 0);
    if (at === undefined) continue;
    mapping[column.key] = at;
    taken.add(at);
  }
  return mapping;
}

/**
 * Rows of separated text. Unlike the reader for bank files
 * (`spreadsheets/delimited`), which drops a stray quote mark, a cell only
 * counts as quoted when the closing mark ends the cell, so
 * `"Love it" she said` keeps its marks. The separator comes from the headings,
 * as captions are full of commas.
 */
function readSeparated(text: string): string[][] {
  const headingLine = text.split("\n").find((line) => line.trim()) ?? "";
  const separator = ["\t", ",", ";"].map((mark) => ({ mark, count: headingLine.replace(/"[^"]*"/g, "").split(mark).length - 1 })).reduce((best, next) => (next.count > best.count ? next : best));
  const mark = separator.count ? separator.mark : null;
  const endsCell = (at: number) => at >= text.length || text[at] === "\n" || text[at] === mark;

  /** A quoted cell starting at `from`, or null when it isn't one. */
  function quotedCell(from: number): { cell: string; end: number } | null {
    let cell = "";
    for (let at = from + 1; at < text.length; at += 1) {
      if (text[at] !== '"') cell += text[at];
      else if (text[at + 1] === '"') {
        cell += '"';
        at += 1;
      } else {
        let end = at + 1;
        while (text[end] === " ") end += 1;
        return endsCell(end) ? { cell, end } : null;
      }
    }
    return null;
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at <= text.length) {
    let start = at;
    while (text[start] === " ") start += 1;
    const quoted = text[start] === '"' ? quotedCell(start) : null;
    let end = quoted?.end ?? at;
    while (!endsCell(end)) end += 1;
    row.push(quoted ? quoted.cell : text.slice(at, end));
    if (text[end] !== mark || mark === null) {
      rows.push(row);
      row = [];
    }
    at = end + 1;
  }
  return rows;
}

const isRule = (line: string) => line.includes("|") && /^[\s|:-]+$/.test(line) && line.includes("-");

function markdownCells(line: string): string[] {
  const inside = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return inside.split(/(?<!\\)\|/).map((cell) => cell.replaceAll("\\|", "|").replace(/<br\s*\/?>/gi, "\n").trim());
}

/** Every table in an AI's answer, whatever it says around them. Null when there isn't one. */
function readMarkdown(text: string): IdeaTable | null {
  const lines = text.split("\n");
  const headings: string[] = [];
  const rows: IdeaTable["rows"] = [];
  let found = false;
  for (let at = 1; at < lines.length; at += 1) {
    if (!isRule(lines[at]) || !lines[at - 1].includes("|")) continue;
    found = true;
    // Several tables share columns of the same name.
    const names = markdownCells(lines[at - 1]);
    const places = names.map((name) => {
      const known = headings.indexOf(name);
      return known >= 0 ? known : headings.push(name) - 1;
    });
    for (at += 1; at < lines.length && lines[at].includes("|"); at += 1) {
      const cells: string[] = [];
      const given = markdownCells(lines[at]);
      places.forEach((place, index) => (cells[place] = given[index] ?? ""));
      rows.push({ row: rows.length + 1, cells: Array.from(cells, (cell) => cell ?? ""), extra: given.slice(names.length).some(Boolean) });
    }
  }
  return found ? { headings, rows } : null;
}

function jsonCell(value: unknown): string {
  if (value == null) return "";
  if (Array.isArray(value)) return value.map(jsonCell).join("\n");
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function readJsonList(text: string): IdeaTable {
  let given: unknown;
  try {
    given = JSON.parse(text);
  } catch {
    throw new ValidationError("That looks like JSON, but it can't be read. It may be cut off at the end.");
  }
  // {"ideas": [...]} as well as the list by itself.
  const list = Array.isArray(given) ? given : Object.values(given as Record<string, unknown>).find(Array.isArray);
  if (!list) throw new ValidationError("There's no list in that JSON.");
  const headings: string[] = [];
  const records = (list as unknown[]).map((entry) => (entry && typeof entry === "object" && !Array.isArray(entry) ? (entry as Record<string, unknown>) : null));
  for (const record of records) for (const name of Object.keys(record ?? {})) if (!headings.includes(name)) headings.push(name);
  if (!headings.length) throw new ValidationError("Each entry in the JSON needs named fields, like {\"hook\": \"…\"}.");
  return { headings, rows: records.map((record, index) => ({ row: index + 1, cells: headings.map((name) => jsonCell(record && Object.hasOwn(record, name) ? record[name] : null)), extra: false })) };
}

/** Reads a pasted or chosen list. */
export function readIdeaTable(input: string): IdeaTable {
  let text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text.trim()) throw new ValidationError("Paste a list or choose a file.");
  // An AI often puts its answer in a code block, with a sentence before it.
  const block = /^[ \t]*```[^\n]*\n([\s\S]*?)\n[ \t]*```[ \t]*$/m.exec(text);
  text = block ? block[1] : text.replace(/^\s*```[^\n]*\n/, "");
  const table = /^\s*(\[\s*[{\]]|\{\s*")/.test(text) ? readJsonList(text) : (readMarkdown(text) ?? separatedTable(text));
  const rows = table.rows.filter(({ cells }) => cells.some((cell) => cell.trim()));
  if (!rows.length) throw new ValidationError("There's nothing under the headings.");
  return { headings: table.headings, rows };
}

function separatedTable(text: string): IdeaTable {
  const all = readSeparated(text);
  const top = all.findIndex((cells) => cells.some((cell) => cell.trim()));
  const headings = all[top].map((heading) => heading.trim());
  // A plain list has no headings: its first line is the first idea, not a name for the rest.
  // A long part, or a space after the comma, is a sentence and not headings.
  const known = new Set(Object.values(IDEA_COLUMNS).flatMap((columns) => columns.flatMap((column) => column.names)));
  if (!headings.some((heading) => known.has(plainName(heading))) && (headings.length === 1 || headings.some((heading) => heading.length > 40) || all[top].some((cell) => /^ \S/.test(cell)))) {
    const lines = headings.length === 1 ? all : text.split("\n").map((line) => [line]);
    return { headings: ["Text"], rows: lines.flatMap((cells, index) => (cells.some((cell) => cell.trim()) ? [{ row: index + 1, cells, extra: false }] : [])) };
  }
  return { headings, rows: all.slice(top + 1).map((cells, index) => ({ row: top + index + 2, cells, extra: cells.slice(headings.length).some((cell) => cell.trim()) })) };
}

/** What someone wrote about sharing. Only a clear yes counts, and a yes that doesn't mention the name leaves it off. */
export function readPermission(text: string): Permission {
  const said = text.trim().toLowerCase().replaceAll("’", "'");
  if (/^(no\b(?!.?name)|n$|never|false|private|declined|refused|not to be shared|don'?t|do not|not ok)/.test(said)) return "no";
  if (/^not\b|\?|ask|unsure|unknown|pending|waiting/.test(said)) return "unknown";
  if (/^(yes\b.*|ok\b.*|okay\b.*|can share\b.*|share\b.*|)(unnamed|anon(ymous(ly)?)?|without (their |the |a )?name|no.?name)$/.test(said)) return "unnamed";
  if (/^(yes\b\W*|ok\b\W*|okay\b\W*|can share |share )?(named|name ok|(with )?(their |the |full |first )?name)$/.test(said)) return "named";
  return /^(yes|y|ok|okay|true|granted|given|approved)$/.test(said) ? "unnamed" : "unknown";
}

/** Only a clear yes, a tick, or the day it went up. */
const isTicked = (text: string) => {
  const said = text.trim().replaceAll("\uFE0F", "").toLowerCase();
  if (/^(yes|y|true|1|x|\[x\]|posted|used|done|published|live|up|[✓✔✅☑🗸])([\s,.:!(].*)?$/u.test(said)) return !/\bnot\b|\bno\b/.test(said);
  // 3/11/2026, 2026-11-03, 3 Nov, Nov 3 2026
  return /^(\d{1,4}[-/.]\d{1,2}([-/.]\d{1,4})?|\d{1,2}(st|nd|rd|th)? [a-z]{3,9}\.?( \d{2,4})?|[a-z]{3,9}\.? \d{1,2}(st|nd|rd|th)?,?( \d{2,4})?)$/.test(said);
};

export type ReadIdea = { row: number; idea: IdeaFields };
export type ListProblem = { row: number; message: string };

/** The ideas in a table, and what's wrong with the rest. The same one twice in the list counts once. */
export function ideasFromTable(kind: IdeaKind, table: IdeaTable, mapping: IdeaMapping): { ideas: ReadIdea[]; repeated: number; problems: ListProblem[] } {
  const ideas: ReadIdea[] = [];
  const problems: ListProblem[] = [];
  const seen = new Set<string>();
  let repeated = 0;
  for (const { row, cells, extra } of table.rows) {
    if (extra) {
      problems.push({ row, message: "It has more columns than the headings, so it can't be read safely." });
      continue;
    }
    const cell = (key: string) => (mapping[key] === undefined ? "" : (cells[mapping[key]] ?? ""));
    const { product, metal, tags, permission, usedBefore, ...words } = Object.fromEntries(["product", "metal", "tags", "permission", "usedBefore", ...IDEA_COLUMNS[kind].map((column) => column.key)].map((key) => [key, cell(key)]));
    const allowed = readPermission(permission);
    // What was written is kept when it isn't one of the four answers.
    const unclear = allowed === "unknown" && permission.trim() && !/^(not asked( yet)?|unknown)$/i.test(permission.trim()) ? `Permission: ${permission.trim()}` : "";
    try {
      const idea = cleanIdea(kind, { ...words, note: [words.note, unclear].filter(Boolean).join("\n"), tags: [product, metal, tags].join("\n"), permission: allowed, usedBefore: isTicked(usedBefore) });
      const key = sameIdeaKey(kind, idea);
      if (seen.has(key)) repeated += 1;
      else ideas.push({ row, idea });
      seen.add(key);
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      problems.push({ row, message: error.message });
    }
  }
  return { ideas, repeated, problems };
}
