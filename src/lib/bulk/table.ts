/**
 * Splits a pasted list or a CSV file into rows and cells.
 *
 * People paste cells from a spreadsheet (tabs), open a CSV file (commas or
 * semicolons, with quotes), or type a list by hand. The rows are read by the
 * usual rules of a table: each separator outside quotes starts a new cell, also
 * in a link. Only a content whose own format has the separator stays complete,
 * for example "WIFI:T:WPA;S:Guest;;". What the cells mean is the work of
 * `reading.ts`.
 */

export const SEPARATORS = ["tab", "semicolon", "comma", "arabic-comma", "none"] as const;

export type Separator = (typeof SEPARATORS)[number];

/** An Arabic keyboard types "،". It is not the same separator as ",": a CSV
 * file of Excel has "،" in its texts with no quotes. */
export const SEPARATOR_MARKS: Record<Separator, string> = {
  tab: "\t",
  semicolon: ";",
  comma: ",",
  "arabic-comma": "،",
  none: "",
};

export interface Cell {
  /** The text without its quotes, and without spaces and hidden marks at its ends. */
  value: string;
  /** The text as the user wrote it. */
  raw: string;
  isQuoted: boolean;
  /** The place in the text, with the quotes. */
  start: number;
  end: number;
}

export interface TableRow {
  cells: Cell[];
  /** The first row is 1. Empty rows count, so it is the number that a spreadsheet shows. */
  number: number;
  /** The place of the row in the text. */
  start: number;
  end: number;
}

/** The rows with a text. `maxRows` stops the work for a first look. */
export function splitRows(text: string, separator: Separator, maxRows = Infinity): TableRow[] {
  const mark = SEPARATOR_MARKS[separator];
  const rows: TableRow[] = [];
  let position = 0;
  let number = 0;
  while (position <= text.length && rows.length < maxRows) {
    const start = position;
    const cells: Cell[] = [];
    let isRowEnd = false;
    while (!isRowEnd) {
      const cell = readQuotedCell(text, position, mark) ?? readPlainCell(text, position, mark);
      cells.push(cell);
      isRowEnd = !isMark(text.charAt(cell.end), mark);
      position = isRowEnd ? cell.end : cell.end + 1;
    }
    number++;
    if (cells.some(({ value }) => value)) rows.push({ cells, number, start, end: position });
    // Go over the line end. After the last row the loop ends.
    position += text.startsWith("\r\n", position) ? 2 : 1;
  }
  return rows;
}

/** False at the end of the text, and when the list has no separator. */
function isMark(letter: string, mark: string): boolean {
  return letter !== "" && letter === mark;
}

/** True when the cell can end here: a separator, the end of the line, or the
 * end of the text comes next. */
function isCellEnd(text: string, at: number, mark: string): boolean {
  const next = text.charAt(at);
  return next === "" || next === "\n" || next === "\r" || isMark(next, mark);
}

/** Marks that nobody sees: for the text direction, and at the start of a file.
 * Phones add the first ones to a copied text. */
const HIDDEN = "\\u061c\\u200b\\u200e\\u200f\\u202a-\\u202e\\u2060\\u2066-\\u2069\\ufeff";
const SPACES = new RegExp(`[ ${HIDDEN}]*`, "y");
const SPACE = new RegExp(`[\\s${HIDDEN}]`);

function skipSpaces(text: string, from: number): number {
  return getMatchEnd(SPACES, text, from) ?? from;
}

function getMatchEnd(pattern: RegExp, text: string, from: number): number | null {
  pattern.lastIndex = from;
  return pattern.test(text) ? pattern.lastIndex : null;
}

/** A phone types these marks in place of ". People type them by hand, so the
 * cell has only one line. */
const TYPED_QUOTES = /[“”„]([^“”„\r\n]*)[“”]|«([^«»\r\n]*)»/y;

/** A cell in quotes, or null when the quote is only a letter of the text, for
 * example in: "Big" table. A cell in quotes can have separators and line ends. */
function readQuotedCell(text: string, from: number, mark: string): Cell | null {
  let position = skipSpaces(text, from);
  if (text.charAt(position) !== '"') {
    TYPED_QUOTES.lastIndex = position;
    const typed = TYPED_QUOTES.exec(text);
    const end = typed && skipSpaces(text, TYPED_QUOTES.lastIndex);
    return end !== null && isCellEnd(text, end, mark)
      ? getCell(text, from, end, typed?.[1] ?? typed?.[2])
      : null;
  }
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
  const end = skipSpaces(text, position + 1);
  return isCellEnd(text, end, mark) ? getCell(text, from, end, value) : null;
}

const LINE_END = /[\r\n]/g;

function readPlainCell(text: string, from: number, mark: string): Cell {
  const complete = getCompleteEnd(text, from, mark);
  LINE_END.lastIndex = complete;
  const lineEnd = LINE_END.exec(text)?.index ?? text.length;
  const next = mark ? text.indexOf(mark, complete) : -1;
  const end = next < 0 || next > lineEnd ? lineEnd : next;
  return getCell(text, from, end);
}

/** `quoted` is the text in the quotes. */
function getCell(text: string, start: number, end: number, quoted?: string): Cell {
  const raw = text.slice(start, end);
  return { value: cleanText(quoted ?? raw), raw, isQuoted: quoted !== undefined, start, end };
}

/** The same row with one cell in place of `count` cells and the separators
 * between them. */
export function mergeCells(text: string, row: TableRow, index: number, count: number): TableRow {
  const cell = getCell(text, row.cells[index].start, row.cells[index + count - 1].end);
  return { ...row, cells: row.cells.toSpliced(index, count, cell) };
}

/** "WIFI:T:WPA;S:Guest;P:secret;;". A field can have each mark, but a semicolon
 * of its text has a "\" before it. */
const FIELDS = /(?:WIFI|MECARD|MATMSG):(?:[A-Z][A-Z0-9-]*:(?:\\.|[^;\\\r\n])*;)+/iy;
const FIELD_START = /[A-Z][A-Z0-9-]*:/iy;
/** A contact or an event. It has more than one line. */
const BLOCK = /BEGIN:(VCARD|VCALENDAR|VEVENT)\b(?:(?!BEGIN:\1)[^])*?END:\1/iy;
/** A map link up to its last pair of coordinates: "@24.7136,46.6753,15z". A
 * domain has at most 253 letters. */
const MAP_LINK =
  /https?:\/\/(?=[^\s/?#,;]*\b(?:maps?|waze|openstreetmap)\b|[^\s/?#,;]+\/maps?\b)[^\s/?#,;]{1,253}(?:(?:(?![,;]https?:)[^\s"])*?[@=/:]-?\d{1,3}\.\d+,-?\d{1,3}\.\d+(?:,-?\d+(?:\.\d+)?[a-z]\b)*)+/iy;
const PLACE =
  /geo:-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?:;(?:crs|u)=[\w.-]+)*(?:\?\w+=(?:-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?)?)?/iy;
const CALL = /tel:[+\d().*#-]+(?:;(?:ext|isub|phone-context)=[\w.+-]+)+/iy;

/** The place where a cell without quotes can end at the earliest: after a
 * content whose format has commas or semicolons. */
function getCompleteEnd(text: string, from: number, mark: string): number {
  const start = skipSpaces(text, from);
  // Most cells have none of these contents.
  if (!/[wmbhgt]/i.test(text.charAt(start))) return from;

  const fieldsEnd = getMatchEnd(FIELDS, text, start);
  if (fieldsEnd !== null) {
    // The usual end is ";;", and some programs write only one or none.
    const isLastField = getMatchEnd(FIELD_START, text, fieldsEnd) === null;
    const ends = [
      ...(text.charAt(fieldsEnd) === ";" ? [fieldsEnd + 1] : []),
      fieldsEnd,
      ...(isLastField ? [fieldsEnd - 1] : []),
    ];
    return ends.find((end) => isCellEnd(text, skipSpaces(text, end), mark)) ?? fieldsEnd;
  }
  for (const pattern of [BLOCK, MAP_LINK, PLACE, CALL]) {
    const end = getMatchEnd(pattern, text, start);
    if (end !== null) return end;
  }
  return from;
}

/** Control characters without the tab and the line end, and broken letters. */
const NOT_A_LETTER = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Cs}/gu;

function cleanText(text: string): string {
  const letters = text.replace(NOT_A_LETTER, "");
  // One pattern for the spaces at the end needs seconds in a text of only spaces.
  let end = letters.length;
  while (end > 0 && SPACE.test(letters.charAt(end - 1))) end--;
  let start = 0;
  while (start < end && SPACE.test(letters.charAt(start))) start++;
  return letters.slice(start, end);
}

/** One row of text for these cells, as `splitRows` reads it again. */
export function joinCells(cells: string[], separator: Exclude<Separator, "none">): string {
  const mark = SEPARATOR_MARKS[separator];
  return cells
    .map((cell) =>
      /^\s*["“”„«]|[\r\n]/.test(cell) || cell.includes(mark) ? `"${cell.replaceAll('"', '""')}"` : cell,
    )
    .join(separator === "tab" ? mark : `${mark} `);
}
