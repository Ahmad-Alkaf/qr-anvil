import { parseLink, toReadableAddress } from "@/lib/ar/link";
import { trimDirectionMarks } from "@/lib/ar/input";
import { detectSeparator, looksLikeLink, splitRows, type Separator, type TableRow } from "./table";

/** More rows need too much time and memory on a phone. */
export const MAX_ROWS = 500;
/** The limit of `name` in the database of the codes. */
export const MAX_NAME_LENGTH = 255;

export interface ListRow {
  /** The same for the same name and the same content. */
  key: string;
  number: number;
  /** Empty when the list has no name for the row. */
  name: string;
  /** The text in a normal code. For a link it is the full address. */
  content: string;
  isLink: boolean;
}

export type RowProblem =
  | "no-content"
  | "not-a-link"
  | "space-in-link"
  | "too-long"
  | "repeated";

export interface WrongRow {
  number: number;
  problem: RowProblem;
  /** What the user wrote, in one line. */
  text: string;
  /** The number of the first row, for a repeated row. */
  sameAs?: number;
  /** The place of the row in the text. */
  start: number;
  end: number;
}

/** What the user can change when the page reads the list in a wrong way. A
 * missing value: the page decides. */
export interface ListChoices {
  separator?: Separator;
  nameColumn?: number;
  contentColumn?: number;
  hasHeading?: boolean;
  /** False: "example.com" is a text, not a link. */
  addHttps?: boolean;
}

export interface ReadList {
  rows: ListRow[];
  wrongRows: WrongRow[];
  separator: Separator;
  /** One label for each column: its heading, or the first cell. */
  columns: string[];
  nameColumn: number;
  contentColumn: number;
  hasHeading: boolean;
  /** The text of the first row, which can be a heading. */
  firstRow: string;
  /** Rows such as "example.com/menu", also when they stay a text. */
  bareLinkCount: number;
  /** All rows with content, also those above the limit. */
  totalCount: number;
  /** Rows with the name of an earlier row and another content. */
  sameNameCount: number;
}

/** The usual words for the heading of a column. */
const NAME_HEADINGS =
  /^(?:name|names|label|labels|title|room|table|device|item|product|location|الاسم|اسم|الأسماء|العنوان|عنوان|الغرفة|الطاولة|الجهاز|المنتج|الموقع)$/i;
const CONTENT_HEADINGS =
  /^(?:url|urls|link|links|web ?site|address|web ?address|text|content|contents|data|value|code|serial(?: number)?|qr(?: code)?|الرابط|رابط|الروابط|الموقع الإلكتروني|النص|نص|المحتوى|محتوى|الرقم التسلسلي|الكود)$/i;

const NO_COLUMN = -1;

export function readList(
  text: string,
  choices: ListChoices = {},
  /** The most bytes that one code can hold. */
  maxBytes = Infinity,
): ReadList {
  const separator = choices.separator ?? detectSeparator(text);
  const split = splitRows(text, separator)
    .map((row) => ({ ...row, cells: row.cells.map(cleanCell) }))
    .filter(({ cells }) => cells.some(Boolean));

  const usualCount = getUsualCellCount(split);
  const automatic = findColumns(split, usualCount, {});
  const filled = split.map((row) => joinLink(text, row, usualCount, automatic.contentColumn));
  const columnCount = filled.reduce((most, { cells }) => Math.max(most, cells.length), 1);
  const { nameColumn, contentColumn } = findColumns(filled, columnCount, choices);
  const hasHeading =
    choices.hasHeading ?? isHeading(filled, automatic.nameColumn, automatic.contentColumn);
  const columns = Array.from({ length: columnCount }, (_, index) => {
    const withCell = filled.find(({ cells }) => cells[index]);
    return withCell?.cells[index] ?? "";
  });

  const rows: ListRow[] = [];
  const wrongRows: WrongRow[] = [];
  const firstRows = new Map<string, number>();
  const contentOfName = new Map<string, string>();
  const body = hasHeading ? filled.slice(1) : filled;
  let bareLinkCount = 0;
  let sameNameCount = 0;

  for (const row of body.slice(0, MAX_ROWS)) {
    const cells = getNameAndContent(row, nameColumn, contentColumn);
    const read = readContent(cells.content, choices.addHttps ?? true);
    const wrong = (problem: RowProblem, sameAs?: number) =>
      wrongRows.push({
        number: row.number,
        problem,
        text: getRowText(row),
        sameAs,
        start: row.start,
        end: row.end,
      });
    if ("problem" in read) {
      wrong(read.problem);
      continue;
    }
    if (new TextEncoder().encode(read.content).byteLength > maxBytes) {
      wrong("too-long");
      continue;
    }
    const name = cells.name.slice(0, MAX_NAME_LENGTH).trim();
    const key = getRowKey(name, read.content);
    const first = firstRows.get(key);
    if (first !== undefined) {
      wrong("repeated", first);
      continue;
    }
    firstRows.set(key, row.number);
    if (read.isBare) bareLinkCount++;
    if (name) {
      if (contentOfName.has(name)) sameNameCount++;
      else contentOfName.set(name, read.content);
    }
    rows.push({ key, number: row.number, name, content: read.content, isLink: read.isLink });
  }

  return {
    rows,
    wrongRows,
    separator,
    columns,
    nameColumn,
    contentColumn,
    hasHeading,
    firstRow: filled[0] ? getRowText(filled[0]) : "",
    bareLinkCount,
    totalCount: body.length,
    sameNameCount,
  };
}

/** The row in one line, for a message. */
function getRowText({ cells }: TableRow): string {
  return toOneLine(cells.filter(Boolean).join(" · "));
}

/** The number of cells that the most rows have. */
function getUsualCellCount(rows: TableRow[]): number {
  const counts = new Map<number, number>();
  for (const { cells } of rows) counts.set(cells.length, (counts.get(cells.length) ?? 0) + 1);
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best), [1, 0])[0];
}

/**
 * A row with too many cells can have a link with a comma that is not in
 * quotes: "Shirt,https://example.com/red,blue". Without this, the code opens
 * another page, and nobody sees it before the print.
 */
function joinLink(
  text: string,
  row: TableRow,
  usualCount: number,
  contentColumn: number,
): TableRow {
  const extra = row.cells.length - usualCount;
  const places = row.places.slice(contentColumn, contentColumn + extra + 1);
  if (extra <= 0 || !/^https?:/i.test(row.cells[contentColumn] ?? "")) return row;
  const link = cleanCell(text.slice(places[0].start, places.at(-1)?.end));
  // A link has no space, and a separator at its end is not a part of it.
  if (/\s/.test(link) || !row.cells[contentColumn + extra]) return row;
  return {
    ...row,
    cells: row.cells.toSpliced(contentColumn, extra + 1, link),
    places: row.places.toSpliced(contentColumn, extra + 1, {
      start: places[0].start,
      end: places[extra].end,
    }),
  };
}

export function getRowKey(name: string, content: string): string {
  return JSON.stringify([name, content]);
}

/** The content as a person reads it. */
export function getReadableContent({ content, isLink }: Pick<ListRow, "content" | "isLink">) {
  return isLink ? toReadableAddress(content) : content;
}

/** Control characters, without the tab and the line end. */
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

function cleanCell(cell: string): string {
  return trimDirectionMarks(cell.replace(CONTROL, "")).trim();
}

function toOneLine(text: string): string {
  return text.replace(/\s+/g, " ");
}

/** "Table 1 https://example.com": a name and a link with only a space between
 * them, or with a mark that is not the separator of the list. */
const NAME_THEN_LINK = /^(.*?[^\s:,;،؛–—-])[\s:,;،؛–—-]+(https?:\/\/\S+)$/i;

function getNameAndContent({ cells }: TableRow, nameColumn: number, contentColumn: number) {
  const name = cells[nameColumn] ?? "";
  const content = cells[contentColumn] ?? "";
  // A row with one filled cell can still have both.
  const only = name && content ? "" : name || content;
  const parts = /^https?:/i.test(only) ? null : NAME_THEN_LINK.exec(only);
  if (parts) return { name: toOneLine(parts[1]), content: parts[2] };
  if (!content && looksLikeLink(name)) return { name: "", content: name };
  return { name: toOneLine(name), content };
}

type ReadContent =
  | { content: string; isLink: boolean; isBare: boolean }
  | { problem: RowProblem };

function readContent(text: string, addHttps: boolean): ReadContent {
  if (!text) return { problem: "no-content" };
  const isFull = /^https?:/i.test(text);
  if (isFull && /\s/.test(text)) return { problem: "space-in-link" };
  const link = isFull || looksLikeLink(text) ? parseLink(text) : null;
  if (link?.status === "ok" && (isFull || addHttps)) {
    return { content: link.address, isLink: true, isBare: !isFull };
  }
  if (isFull) {
    const isTooLong = link?.status === "invalid" && link.problem === "too-long";
    return { problem: isTooLong ? "too-long" : "not-a-link" };
  }
  return { content: text, isLink: false, isBare: link?.status === "ok" };
}

function findColumns(rows: TableRow[], columnCount: number, choices: ListChoices) {
  const indexes = Array.from({ length: columnCount }, (_, index) => index);
  const heading = rows[0]?.cells ?? [];
  const getLinkCount = (index: number) =>
    rows.filter(({ cells }) => looksLikeLink(cells[index] ?? "")).length;

  let contentColumn = choices.contentColumn ?? NO_COLUMN;
  if (contentColumn < 0 || contentColumn >= columnCount) {
    const counts = indexes.map(getLinkCount);
    const most = Math.max(0, ...counts);
    const byHeading = indexes.find(
      (index) => CONTENT_HEADINGS.test(heading[index] ?? "") && counts[index] === most,
    );
    // Without links, the usual sequence is the name and then the text.
    contentColumn =
      byHeading ?? (most > 0 ? counts.lastIndexOf(most) : Math.min(1, columnCount - 1));
  }

  let nameColumn = choices.nameColumn ?? NO_COLUMN;
  const isChosen = choices.nameColumn !== undefined && choices.nameColumn < columnCount;
  if (!isChosen) {
    const others = indexes.filter((index) => index !== contentColumn);
    nameColumn =
      others.find((index) => NAME_HEADINGS.test(heading[index] ?? "")) ?? others[0] ?? NO_COLUMN;
  }
  return { nameColumn, contentColumn };
}

function isHeading(rows: TableRow[], nameColumn: number, contentColumn: number): boolean {
  if (rows.length < 2) return false;
  const name = rows[0].cells[nameColumn] ?? "";
  const content = rows[0].cells[contentColumn] ?? "";
  if (looksLikeLink(content) || looksLikeLink(name)) return false;
  if (CONTENT_HEADINGS.test(content)) return true;
  // "Table | Page" above rows that all have a link. A first row with a serial
  // number is not a heading.
  const isTitle = name !== "" && content !== "" && !/\d/.test(content);
  return isTitle && rows.slice(1).every(({ cells }) => isLink(cells[contentColumn] ?? ""));
}

/** Also "menu.pdf" looks like a domain, but it is a file name. */
function isLink(text: string): boolean {
  return looksLikeLink(text) && parseLink(text).status === "ok";
}
