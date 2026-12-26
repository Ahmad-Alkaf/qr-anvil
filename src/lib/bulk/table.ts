import { trimDirectionMarks } from "@/lib/ar/input";

/**
 * Splits a pasted list or a CSV file into rows and cells.
 *
 * People paste cells from a spreadsheet (tabs), open a CSV file (commas or
 * semicolons, with quotes), or type a list by hand. So a wrong quote must not
 * swallow the rows after it, and a comma inside a link is not a separator.
 */

export type Separator = "tab" | "semicolon" | "comma" | "arabic-comma" | "none";

/** An Arabic keyboard types "،". It is not the same separator as ",": a CSV
 * file of Excel has "،" in its texts with no quotes. */
const SEPARATOR_MARKS: Record<Separator, string> = {
  tab: "\t",
  semicolon: ";",
  comma: ",",
  "arabic-comma": "،",
  none: "",
};

export interface TableRow {
  cells: string[];
  /** The place of each cell in the text, with its quotes. */
  places: { start: number; end: number }[];
  /** The first row is 1. Empty rows count, so it is the number that a spreadsheet shows. */
  number: number;
  /** The place of the row in the text. */
  start: number;
  end: number;
}

const LINE_END = /\r\n|\n|\r/g;

export function splitRows(text: string, separator: Separator): TableRow[] {
  const mark = SEPARATOR_MARKS[separator];
  const rows: TableRow[] = [];
  let position = 0;
  while (position <= text.length) {
    const start = position;
    const cells: string[] = [];
    const places: TableRow["places"] = [];
    let isRowEnd = false;
    while (!isRowEnd) {
      const cell = readQuotedCell(text, position, mark) ?? readPlainCell(text, position, mark);
      cells.push(cell.value);
      places.push({ start: position, end: cell.end });
      isRowEnd = !isMark(text.charAt(cell.end), mark);
      position = isRowEnd ? cell.end : cell.end + 1;
    }
    rows.push({ cells, places, number: rows.length + 1, start, end: position });
    // Go over the line end. After the last row the loop ends.
    position += text.startsWith("\r\n", position) ? 2 : 1;
  }
  return rows;
}

/** False at the end of the text, and when the list has no separator. */
function isMark(letter: string, mark: string): boolean {
  return letter !== "" && letter === mark;
}

interface Cell {
  value: string;
  /** The place of the separator or of the line end after the cell. */
  end: number;
}

/** A cell in quotes, or null when the quote is only a letter of the text, for
 * example in: "Big" table. A cell in quotes can have separators and line ends. */
function readQuotedCell(text: string, from: number, mark: string): Cell | null {
  let position = from;
  while (text.charAt(position) === " ") position++;
  if (text.charAt(position) !== '"') return null;
  let value = "";
  for (;;) {
    const quote = text.indexOf('"', position + 1);
    if (quote < 0) return null;
    value += text.slice(position + 1, quote);
    position = quote;
    if (text.charAt(quote + 1) !== '"') break;
    // Two quotes are one quote of the text.
    value += '"';
    position++;
  }
  let end = position + 1;
  while (text.charAt(end) === " ") end++;
  const next = text.charAt(end);
  return next === "" || next === "\n" || next === "\r" || isMark(next, mark)
    ? { value, end }
    : null;
}

function readPlainCell(text: string, from: number, mark: string): Cell {
  LINE_END.lastIndex = from;
  const lineEnd = LINE_END.exec(text)?.index ?? text.length;
  let end = from;
  while (end < lineEnd) {
    if (isMark(text.charAt(end), mark) && !isInsideLink(text.slice(from, lineEnd), end - from)) {
      break;
    }
    end++;
  }
  return { value: text.slice(from, end), end };
}

/** A pair of coordinates, as in the links of maps: "@24.7136,46.6753,15z". */
const COORDINATE_BEFORE = /-?\d{1,3}\.\d+$/;
const COORDINATE_AFTER = /^-?\d{1,3}\.\d+/;
const ZOOM_AFTER = /^\d+(?:\.\d+)?[a-z]/;
/** The rest of an address, not a name: "123.html", "b/page", "x=1". */
const ADDRESS_PART = /[/?&=%#]|\.[a-z]{2,5}$/i;

/**
 * True for a comma or a semicolon that is a part of a link without quotes.
 * `line` starts with the cell, and `at` is the place of the mark in it.
 */
function isInsideLink(line: string, at: number): boolean {
  const before = trimDirectionMarks(line.slice(0, at)).trimStart();
  if (line.charAt(at) === "\t" || !/^https?:\/\/\S*$/i.test(before)) return false;
  const after = line.slice(at + 1);
  if (COORDINATE_BEFORE.test(before)) {
    if (COORDINATE_AFTER.test(after) || ZOOM_AFTER.test(after)) return true;
  }
  const next = after.split(/[,;،؛]/, 1)[0];
  return !/\s/.test(next) && !/^https?:/i.test(next) && ADDRESS_PART.test(next);
}

const LINK = /^(?:https?:\/\/|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[:/?#]\S*)?$)/i;

export function looksLikeLink(cell: string): boolean {
  return LINK.test(trimDirectionMarks(cell).trim());
}

/**
 * The separator of the list. With links in the list, it is the one that gives
 * the most rows with a link and a second cell. Without links, a comma or a
 * semicolon counts only when each row has the same number of cells: "Room 101,
 * first floor" can also be one text, but then the user sees it and can change
 * it. A tab always comes from a spreadsheet.
 */
export function detectSeparator(text: string): Separator {
  const linkCount = splitRows(text, "none").filter(({ cells }) =>
    /https?:\/\//i.test(cells[0]),
  ).length;
  let best: Separator = "none";
  let bestCount = 0;
  for (const separator of ["tab", "semicolon", "comma", "arabic-comma"] as const) {
    const count = getTableRowCount(text, separator, linkCount);
    if (count > bestCount) {
      best = separator;
      bestCount = count;
    }
  }
  return best;
}

/** The rows that this separator splits in a useful way, or 0. */
function getTableRowCount(text: string, separator: Separator, linkCount: number): number {
  const rows = splitRows(text, separator)
    .map(({ cells }) => cells.filter((cell) => cell.trim()))
    .filter(({ length }) => length > 0);
  const withMore = rows.filter(({ length }) => length > 1);
  const nameFirst = withMore.filter((cells) => cells.slice(1).some(looksLikeLink)).length;
  const linkFirst = withMore.filter((cells) => looksLikeLink(cells[0])).length;
  if (nameFirst > 0) return nameFirst + linkFirst;
  // One link with a comma in a list of links does not make a table.
  if (linkFirst > 0 || linkCount > 0) return linkFirst * 2 > linkCount ? linkFirst : 0;
  const isTable = separator === "tab" || rows.every(({ length }) => length === rows[0].length);
  return isTable ? withMore.length : 0;
}

/** One row of text for these cells, as `splitRows` reads it again. */
export function joinCells(cells: string[], separator: Exclude<Separator, "none">): string {
  const mark = SEPARATOR_MARKS[separator];
  return cells
    .map((cell) =>
      /^\s*"|[\r\n]/.test(cell) || cell.includes(mark) ? `"${cell.replaceAll('"', '""')}"` : cell,
    )
    .join(separator === "tab" ? mark : `${mark} `);
}
