import { parseLink, toReadableAddress } from "@/lib/ar/link";
import { findAddress, isPhoneCode, looksLikeWrongLink } from "./address";
import {
  applyReading,
  getNameRank,
  getReadings,
  getUsualCount,
  isNumberTitle,
  isUsualTitle,
  LINK_HEADING,
  MAX_OPTIONS,
  type FixedChoices,
  type Reading,
  type Table,
} from "./reading";
import { SEPARATOR_MARKS, splitRows, type Separator, type TableRow } from "./table";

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
  | "repeated"
  /** The link is not in the column of the links. */
  | "other-column"
  /** A text without quotes that has the separator in it. */
  | "more-cells"
  | TextProblem;

/** Why the page does not make a code of a text before the user accepts it. */
export type TextProblem =
  /** The other rows have links. */
  | "text"
  /** "htps://example.com". */
  | "link-error"
  /** "6.281E+12": a spreadsheet shows a long number in this way. */
  | "short-number"
  /** A link is in the text, and the code would not open it. */
  | "link-in-text";

/** A place in the text of the user. */
export interface RowPlace {
  number: number;
  start: number;
  end: number;
}

export interface WrongRow extends RowPlace {
  problem: RowProblem;
  /** What the user wrote, each cell in one line. */
  cells: string[];
  /** The number of the first row, for a repeated row. */
  sameAs?: number;
  /** The text for `ListChoices.texts`, when the user can accept it. */
  acceptable?: string;
}

/** A row with more than one line in quotes. A quote that has no meaning can
 * join rows, and then their codes are not made. */
export interface JoinedRow extends RowPlace {
  lineCount: number;
}

/** What the user can change when the page reads the list in a wrong way. A
 * missing value: the page decides. */
export interface ListChoices extends FixedChoices {
  nameColumn?: number;
  /** False: "example.com" is a text, not a link. */
  addHttps?: boolean;
  /** The answer to `ReadList.question`. */
  answer?: Reading;
  /** The texts that the user accepts in a list of links. */
  texts?: string[];
  /** For the rows with the name of another Tracked code, by `ListRow.key`. */
  sameNames?: Record<string, SameNameChoice>;
}

/** The code of the account, or a new one with the link of the list. */
export type SameNameChoice = "present" | "new";

/** The list has more than one meaning, and the user knows the correct one. */
export interface ListQuestion {
  /** The rows that are the example. Usually, one row shows the difference
   * between all choices. */
  rows: { number: number; text: string }[];
  isLink: boolean;
  options: {
    reading: Reading;
    /** The heading of its column, when the columns are the difference. */
    heading: string;
    /** The code of each row in `rows`. Only the first one always has a content. */
    examples: { name: string; content: string }[];
  }[];
  /** The place of the answer in `options`, or -1. */
  answer: number;
}

export interface ReadList {
  /** Without an answer, no row is sure. */
  question: ListQuestion | null;
  rows: ListRow[];
  wrongRows: WrongRow[];
  joinedRows: JoinedRow[];
  separator: Separator;
  /** One label for each column: its heading, or the first cell. */
  columns: string[];
  nameColumn: number;
  contentColumn: number;
  hasHeading: boolean;
  /** The first row can be a heading. */
  mayHaveHeading: boolean;
  /** The cells of the first row, which can be a heading. */
  firstRow: string[];
  /** Rows such as "example.com/menu", also when they stay a text. */
  bareLinkCount: number;
  /** All rows with content, also those above the limit. */
  totalCount: number;
  /** Rows with the name of an earlier row and another content. */
  sameNameCount: number;
  /** The text that all codes have: probably a word with a link behind it. */
  sameText: string | null;
}

/** With a heading, and one more to know that the list is too long. */
const MAX_READ_ROWS = MAX_ROWS + 2;

const NO_COLUMN = -1;

export function readList(
  text: string,
  choices: ListChoices = {},
  /** The most bytes that one code can hold. */
  maxBytes = Infinity,
): ReadList {
  const { readings, getTable } = getReadings(text, choices, MAX_READ_ROWS);
  const views = getDifferentViews(
    readings.map((reading) => getView(text, getTable(reading.separator), reading, choices)),
  );
  const question = views.length > 1 ? getQuestion(views, choices.answer) : null;
  const view = views[Math.max(0, question?.answer ?? 0)];
  const { table, reading, nameColumn, cells: allCells } = view;

  const contents = allCells.map(({ content }) => readContent(content, choices.addHttps ?? true));
  const linkedRows = view.rows.filter(
    (_, index) => table.body[index].addresses[reading.contentColumn],
  );
  const heading = table.heading?.cells[reading.contentColumn]?.value ?? "";
  // A text next to a link is perhaps an error, so the user must accept it.
  const hasLinks =
    LINK_HEADING.test(heading) ||
    table.body.some(({ addresses }) => {
      const address = addresses[reading.contentColumn];
      return address && (address.isFull || choices.addHttps !== false);
    });
  const usualCount =
    table.heading?.cells.length ??
    getUsualCount(linkedRows.length > 0 ? linkedRows : view.rows).count;
  // The answer of the user tells where a text ends.
  const isEndSure =
    !table.hasAddresses &&
    question?.options.some(
      (option) =>
        option.reading.contentColumn === reading.contentColumn &&
        option.reading.cellsAfter !== reading.cellsAfter,
    );

  const rows: ListRow[] = [];
  const wrongRows: WrongRow[] = [];
  const firstRows = new Map<string, number>();
  const contentOfName = new Map<string, string>();
  let bareLinkCount = 0;
  let sameNameCount = 0;

  for (const [index, row] of table.body.slice(0, MAX_ROWS).entries()) {
    const read = contents[index];
    const wrong = (problem: RowProblem, more?: Pick<WrongRow, "sameAs" | "acceptable">) =>
      wrongRows.push({ ...getPlace(row), problem, cells: getShownCells(row), ...more });

    // A Wi-Fi code is not a link, but it is in the correct column.
    const hasLink =
      ("isLink" in read && read.isLink) || row.addresses[reading.contentColumn]?.isFull;
    const hasLinkElsewhere = row.addresses.some(
      (address, column) => address?.isFull && column !== reading.contentColumn,
    );
    if (!hasLink && linkedRows.length > 0 && hasLinkElsewhere && allCells[index].isInColumn) {
      wrong("other-column");
      continue;
    }
    if ("problem" in read) {
      wrong(read.problem);
      continue;
    }
    const { content, isLink, isBare } = read;
    if (new TextEncoder().encode(content).byteLength > maxBytes) {
      wrong("too-long");
      continue;
    }
    if (isText(read)) {
      const hasMoreCells =
        row.cells.length > usualCount &&
        !row.cells[reading.contentColumn]?.isQuoted &&
        row.cells.slice(reading.contentColumn + 1).some(({ value }) => value);
      if (hasMoreCells && !isEndSure) {
        wrong("more-cells");
        continue;
      }
      const isAccepted = choices.texts?.includes(content) || (isBare && choices.addHttps === false);
      const problem = isAccepted ? null : getTextProblem(content, hasLinks);
      if (problem) {
        wrong(problem, { acceptable: content });
        continue;
      }
    }
    const name = shortenName(allCells[index].name);
    const key = getRowKey(name, content);
    const first = firstRows.get(key);
    if (first !== undefined) {
      wrong("repeated", { sameAs: first });
      continue;
    }
    firstRows.set(key, row.number);
    if (isBare) bareLinkCount++;
    if (name) {
      if (contentOfName.has(name)) sameNameCount++;
      else contentOfName.set(name, content);
    }
    rows.push({ key, number: row.number, name, content, isLink });
  }

  const allRows = table.heading ? [table.heading, ...table.body] : table.body;
  return {
    question,
    rows,
    wrongRows,
    joinedRows: getJoinedRows(allRows, reading.separator),
    separator: reading.separator,
    columns: view.columns,
    nameColumn,
    contentColumn: reading.contentColumn,
    hasHeading: table.heading !== null,
    mayHaveHeading: mayHaveHeading(allCells),
    firstRow: allRows[0] ? getShownCells(allRows[0]) : [],
    bareLinkCount,
    totalCount:
      allRows.length < MAX_READ_ROWS
        ? table.body.length
        : splitRows(text, reading.separator).length - (table.heading ? 1 : 0),
    sameNameCount,
    sameText: getSameText(rows),
  };
}

/** The first row can be a heading that the page does not know. */
function getSameText(rows: ListRow[]): string | null {
  if (rows.length < 2 || !rows.every(isText)) return null;
  const [text, ...others] = new Set(rows.slice(rows.length > 2 ? 1 : 0).map(({ content }) => content));
  return others.length === 0 ? text : null;
}

interface RowCells {
  name: string;
  content: string;
  /** False when the row has only one cell, and it is in another column. */
  isInColumn: boolean;
}

/** The list with one of its meanings. */
interface View {
  table: Table;
  reading: Reading;
  nameColumn: number;
  columns: string[];
  /** The rows of `table.body`, each with its complete content in one cell. */
  rows: TableRow[];
  /** The name and the content of each row. */
  cells: RowCells[];
}

function getView(text: string, table: Table, reading: Reading, choices: ListChoices): View {
  const rows = table.body.map((row) => applyReading(text, table, row, reading));
  const headings = table.heading?.cells.map(({ value }) => value) ?? [];
  const columnCount = Math.max(headings.length, ...rows.map(({ cells }) => cells.length), 1);
  const columns = Array.from(
    { length: columnCount },
    (_, index) =>
      headings[index] || (rows.find(({ cells }) => cells[index]?.value)?.cells[index].value ?? ""),
  );
  // An empty column after the last separator is not a column of the user.
  while (columns.length > 1 && !columns.at(-1)) columns.pop();
  const nameColumn =
    choices.nameColumn !== undefined && choices.nameColumn < columns.length
      ? choices.nameColumn
      : getNameColumn(rows, columns, headings, reading.contentColumn, table.hasAddresses);
  const cells = rows.map((row) => getNameAndContent(row, nameColumn, reading.contentColumn));
  return { table, reading, nameColumn, columns, rows, cells };
}

function getNameColumn(
  rows: TableRow[],
  columns: string[],
  headings: string[],
  contentColumn: number,
  hasAddresses: boolean,
): number {
  const all = columns.flatMap((_, index) => (index === contentColumn ? [] : [index]));
  // "Guest | Table | Meal": in a list of texts, only a number before "Table"
  // tells that the tables are the names.
  const isUsualName = hasAddresses || isNumberTitle(headings[all[0]] ?? "");
  const getRank = (index: number) => {
    const rank = getNameRank(headings[index] ?? "");
    return rank === 1 && !isUsualName ? 0 : rank;
  };
  /** False for a column with merged cells: only the first row of a group has a text. */
  const isFilled = (index: number) =>
    rows.filter(({ cells }) => cells[index]?.value).length * 2 > rows.length;
  const others = all.toSorted(
    (a, b) => getRank(b) - getRank(a) || Number(isFilled(b)) - Number(isFilled(a)),
  );
  const isMostly = (index: number, isKind: (value: string) => boolean) => {
    const values = rows.map(({ cells }) => cells[index]?.value ?? "").filter(Boolean);
    return values.filter(isKind).length * 2 > values.length;
  };
  // "booking.com" can be a name, but not next to a column of texts.
  return (
    others.find((index) => isMostly(index, (value) => !findAddress(value))) ??
    others.find((index) => isMostly(index, (value) => !findAddress(value)?.isFull)) ??
    NO_COLUMN
  );
}

/** One view for each different list of contents. */
function getDifferentViews(views: View[]): View[] {
  const seen = new Set<string>();
  const different = views.filter(({ cells }) => {
    const contents = JSON.stringify(cells.map(({ content }) => content));
    return !seen.has(contents) && seen.add(contents);
  });
  // The example of the question needs a row with a content in each answer.
  while (different.length > 1 && getFullRows(different).length === 0) {
    const counts = different.map(({ cells }) => cells.filter(({ content }) => content).length);
    different.splice(counts.lastIndexOf(Math.min(...counts)), 1);
  }
  // The first and the last ones are the shortest and the longest content.
  return different.length > MAX_OPTIONS
    ? [...different.slice(0, MAX_OPTIONS - 1), different[different.length - 1]]
    : different;
}

/** The rows in which each view has a content. */
function getFullRows(views: View[]): number[] {
  return views[0].cells.flatMap((_, index) =>
    views.every(({ cells }) => cells[index]?.content) ? [index] : [],
  );
}

function getQuestion(views: View[], answer: Reading | undefined): ListQuestion {
  const { table, reading } = views[0];
  const examples = getExampleRows(views);
  const hasColumns = new Set(views.map((view) => view.reading.contentColumn)).size > 1;
  const options = views.map((view) => ({
    reading: view.reading,
    heading:
      (hasColumns && view.table.heading?.cells[view.reading.contentColumn]?.value) || "",
    examples: examples.map((index) => {
      const { name, content } = view.cells[index];
      return { name, content };
    }),
  }));
  return {
    rows: examples.map((index) => ({
      number: table.body[index].number,
      text: toOneLine(
        table.body[index].cells.map(({ raw }) => raw).join(SEPARATOR_MARKS[reading.separator]),
      ),
    })),
    isLink: options.some((option) => option.examples.some(({ content }) => findAddress(content))),
    options,
    answer: answer
      ? options.findIndex(
          ({ reading }) =>
            reading.separator === answer.separator &&
            reading.contentColumn === answer.contentColumn &&
            reading.cellsAfter === answer.cellsAfter,
        )
      : -1,
  };
}

/** The rows in which each view has another content: first the row that shows the
 * most differences, and more rows only when two views are the same in it. */
function getExampleRows(views: View[]): number[] {
  const length = Math.min(...views.map(({ cells }) => cells.length));
  const all = Array.from({ length }, (_, index) => index);
  const full = getFullRows(views);
  // The first row can be a heading that the page does not know.
  const sure = full.filter((index) => index > 0 || !mayHaveHeading(views[0].cells));
  const examples: number[] = [];
  const countDifferent = (rows: number[]) =>
    new Set(views.map(({ cells }) => JSON.stringify(rows.map((index) => cells[index].content)))).size;
  for (const rows of [sure.length > 0 ? sure : full, all]) {
    let count = countDifferent(examples);
    while (count < views.length) {
      const counts = rows.map((index) => countDifferent([...examples, index]));
      const most = Math.max(...counts);
      if (most <= count) break;
      examples.push(rows[counts.indexOf(most)]);
      count = most;
    }
  }
  return examples.sort((a, b) => a - b);
}

/** The page shows the choice for the heading, not selected. The first row has only
 * titles, and one is a usual word, or below it there is a number, a link, or an email
 * address in each content, a number in each name, or the same text in each content. */
function mayHaveHeading([first, ...others]: RowCells[]): boolean {
  if (!first?.content || others.length === 0) return false;
  if (/\p{Nd}/u.test(first.name + first.content) || findAddress(first.content)) return false;
  if (isUsualTitle(first.name) || isUsualTitle(first.content)) return true;
  return (
    others.length > 1 &&
    first.name !== "" &&
    (others.every(({ content }) => /[\p{Nd}@]/u.test(content) || findAddress(content)) ||
      others.every(({ name }) => /\p{Nd}/u.test(name)) ||
      others.every(({ content }) => content === others[0].content && content !== first.content))
  );
}

function getPlace({ number, start, end }: TableRow): RowPlace {
  return { number, start, end };
}

const MAX_SHOWN_LETTERS = 80;

/** The cells for a message. A wrong link shows its start, where the error is. */
function getShownCells({ cells }: TableRow): string[] {
  return cells
    .map(({ value }) => toOneLine(value))
    .filter(Boolean)
    .map((text) => {
      const letters = Array.from(text);
      return letters.length > MAX_SHOWN_LETTERS
        ? `${letters.slice(0, MAX_SHOWN_LETTERS).join("")}…`
        : text;
    });
}

/** Rows with a cell in quotes that has the marks of more rows in it. */
function getJoinedRows(rows: TableRow[], separator: Separator): JoinedRow[] {
  const mark = SEPARATOR_MARKS[separator];
  return rows.flatMap((row) => {
    const isJoined = row.cells.some(
      ({ value, isQuoted }) =>
        isQuoted &&
        /[\r\n]/.test(value) &&
        !isPhoneCode(value) &&
        ((mark !== "" && value.includes(mark)) || value.includes("://")),
    );
    if (!isJoined) return [];
    const lines = row.cells.flatMap(({ raw }) => raw.match(/\r\n|\n|\r/g) ?? []);
    return [{ ...getPlace(row), lineCount: lines.length + 1 }];
  });
}

/** What the codes have in them. */
export interface ContentCount {
  links: number;
  texts: number;
  /** For example a Wi-Fi network, a contact, or a phone number. */
  others: number;
}

export function countContents(rows: readonly ListRow[]): ContentCount {
  const count: ContentCount = { links: 0, texts: 0, others: 0 };
  for (const { content, isLink } of rows) {
    if (isLink) count.links++;
    else if (isPhoneCode(content)) count.others++;
    else count.texts++;
  }
  return count;
}

export function getRowKey(name: string, content: string): string {
  return JSON.stringify([name, content]);
}

/** The content as a person reads it. */
export function getReadableContent({ content, isLink }: Pick<ListRow, "content" | "isLink">) {
  return isLink ? toReadableAddress(content) : content;
}

function toOneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The name with the length that the account can save, without a half letter. */
function shortenName(name: string): string {
  return name
    .slice(0, MAX_NAME_LENGTH)
    .replace(/[\ud800-\udbff]$/, "")
    .trim();
}

function getNameAndContent(
  { cells }: TableRow,
  nameColumn: number,
  contentColumn: number,
): RowCells {
  const name = cells[nameColumn]?.value ?? "";
  const content = cells[contentColumn]?.value ?? "";
  const found = findAddress(content);
  // The name and the link can be in one cell.
  if (found?.name) return { name: toOneLine(found.name), content: found.address, isInColumn: true };
  if (content) return { name: toOneLine(name), content, isInColumn: true };
  const [only, ...more] = cells.filter(({ value }) => value);
  const other = only && more.length === 0 ? findAddress(only.value) : null;
  return other?.isFull
    ? { name: toOneLine(other.name), content: other.address, isInColumn: false }
    : { name: toOneLine(name), content: "", isInColumn: true };
}

interface Content {
  content: string;
  isLink: boolean;
  /** "example.com/menu", without "https://". */
  isBare: boolean;
}

type ReadContent = Content | { problem: RowProblem };

function isText({ content, isLink }: Pick<Content, "content" | "isLink">): boolean {
  return !isLink && !isPhoneCode(content);
}

function readContent(text: string, addHttps: boolean): ReadContent {
  if (!text) return { problem: "no-content" };
  const isFull = /^https?:/i.test(text);
  if (isFull && /\s/.test(text)) return { problem: "space-in-link" };
  // The other quote is in another cell, or a web page shows only the start.
  if (isFull && /["“”„«»…]$/.test(text)) return { problem: "not-a-link" };
  const link = isFull || findAddress(text)?.isFull === false ? parseLink(text) : null;
  if (link?.status === "ok" && (isFull || addHttps)) {
    return { content: link.address, isLink: true, isBare: !isFull };
  }
  if (isFull) {
    const isTooLong = link?.status === "invalid" && link.problem === "too-long";
    return { problem: isTooLong ? "too-long" : "not-a-link" };
  }
  return { content: text, isLink: false, isBare: link?.status === "ok" };
}

function getTextProblem(content: string, hasLinks: boolean): TextProblem | null {
  if (looksLikeWrongLink(content)) return "link-error";
  if (/^-?\d(?:[.,]\d+)?E\+\d+$/i.test(content)) return "short-number";
  if (/https?:\/\//i.test(content)) return "link-in-text";
  return hasLinks ? "text" : null;
}
