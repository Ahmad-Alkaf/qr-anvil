import { canContinue, findAddress, type FoundAddress } from "./address";
import {
  mergeCells,
  SEPARATOR_MARKS,
  SEPARATORS,
  splitRows,
  type Separator,
  type TableRow,
} from "./table";

/**
 * Finds the possible meanings of a list. A separator after a link can start a
 * new column, or it can be a part of the link: "A,https://example.com/red,blue".
 * One row does not tell which one is correct, so the full list is the evidence.
 * When more than one meaning is left, the page asks the user, because a wrong
 * code shows only after the print.
 */

/** One meaning of the list. */
export interface Reading {
  separator: Separator;
  contentColumn: number;
  /** The cells after the content that are columns of the list. The others are a
   * part of the content, because it has the separator in it. "all": each
   * separator starts a new column. */
  cellsAfter: number | "all";
}

/** The choices of the user that leave fewer readings. */
export interface FixedChoices {
  separator?: Separator;
  contentColumn?: number;
  hasHeading?: boolean;
}

/** A row, and the address in each of its cells. */
interface Row extends TableRow {
  addresses: (FoundAddress | null)[];
}

/** The rows of the list with one separator. */
export interface Table {
  separator: Separator;
  heading: Row | null;
  /** The rows after the heading. */
  body: Row[];
  /** False for a list of texts. */
  hasAddresses: boolean;
}

/** "Device name" and "اسم الجهاز". */
const NAME_WORD =
  /(?:^|[^a-z])names?(?:$|[^a-z])|(?:^|\s)(?:ال)?(?:[اإ]سم|[أا]سماء)(?:$|\s)/i;
/** The name of a user, an email address, or a file is not the one of the row. */
const OTHER_NAME =
  /(?:^|[^a-z])(?:user|e-?mail|file)[\s_-]names?|سم\s(?:ال)?(?:مستخدم|بريد|ملف)/i;
/** The usual words for the heading of a column. */
const NAME_HEADINGS =
  /^(?:labels?|title|room|table|device|item|product|العنوان|عنوان|الغرفة|الطاولة|الجهاز|المنتج)$/i;
const CONTENT_HEADINGS =
  /^(?:url|urls|link|links|web ?site|address|web ?address|text|content|contents|data|value|code|serial(?: (?:number|no\.?))?|qr(?: code)?|الرابط|رابط|الروابط|الموقع الإلكتروني|النص|نص|المحتوى|محتوى|الرقم التسلسلي|الكود)$/i;
/** The heading of a column that has only links. */
export const LINK_HEADING =
  /^(?:url|urls|link|links|web ?site|web ?address|الرابط|رابط|الروابط|الموقع الإلكتروني)$/i;
/** A column of pictures is not the page that a code opens. */
const PICTURE_HEADING =
  /(?:^|[^a-z])(?:image|photo|picture|logo)s?(?:$|[^a-z])|صور|شعار/i;

/** More choices do not help the user. */
const MAX_COLUMNS_TO_ASK = 5;
const MAX_MIDDLE_ENDS = 2;

/** How sure the heading tells that its column has the names: 2, 1, or 0. */
export function getNameRank(heading: string): number {
  if (NAME_WORD.test(heading) && !OTHER_NAME.test(heading)) return 2;
  return NAME_HEADINGS.test(heading) ? 1 : 0;
}

/** All meanings that the list does not exclude, with the strict reading of a
 * table first. The page looks at the first `maxRows` rows. */
export function getReadings(text: string, choices: FixedChoices, maxRows: number) {
  const tables = new Map<Separator, Table>();
  const getTable = (separator: Separator) => {
    const known = tables.get(separator);
    if (known) return known;
    const table = readTable(splitRows(text, separator, maxRows), separator, choices.hasHeading);
    tables.set(separator, table);
    return table;
  };
  const separators = choices.separator ? [choices.separator] : getSeparators(text, getTable);
  const readings = separators.flatMap((separator) => {
    const table = getTable(separator);
    const count = getColumnCount(table);
    const chosen = choices.contentColumn;
    const columns =
      chosen !== undefined && chosen < count ? [chosen] : getContentColumns(table, count);
    return columns.flatMap((contentColumn) =>
      getEnds(table, contentColumn).map(
        (cellsAfter): Reading => ({ separator, contentColumn, cellsAfter }),
      ),
    );
  });
  return { readings, getTable };
}

function readTable(lines: TableRow[], separator: Separator, hasHeading?: boolean): Table {
  const rows = lines.map((row) => ({
    ...row,
    addresses: row.cells.map(({ value }) => findAddress(value)),
  }));
  const isFirstHeading = rows.length > 0 && (hasHeading ?? isHeading(rows));
  const body = isFirstHeading ? rows.slice(1) : rows;
  return {
    separator,
    heading: isFirstHeading ? rows[0] : null,
    body,
    hasAddresses: body.some(({ addresses }) => addresses.some(Boolean)),
  };
}

/** The first row is a heading when it has the usual words, or when it has only
 * titles, and the rows below it have links. */
function isHeading([first, ...others]: Row[]): boolean {
  if (others.length === 0 || first.addresses.some(Boolean)) return false;
  const titles = first.cells.map(({ value }) => value).filter(Boolean);
  if (titles.some((title) => CONTENT_HEADINGS.test(title))) return true;
  const linkCount = others.filter(({ addresses }) => addresses.some(Boolean)).length;
  // A first row with a serial number or an email address is not a heading.
  return (
    titles.length > 1 && linkCount * 2 > others.length && !titles.some((title) => /[\d@]/.test(title))
  );
}

/** The cells up to the last one with a text. */
function getFilledCount({ cells }: TableRow): number {
  return cells.findLastIndex(({ value }) => value) + 1;
}

function getColumnCount({ heading, body }: Table): number {
  return Math.max(1, ...(heading ? [heading, ...body] : body).map(getFilledCount));
}

/** The number of cells that the most rows have, and the share of these rows. */
export function getUsualCount(rows: TableRow[]): { count: number; share: number } {
  const counts = new Map<number, number>();
  for (const { cells } of rows) counts.set(cells.length, (counts.get(cells.length) ?? 0) + 1);
  const [count, rowCount] = [...counts].reduce(
    (best, entry) => (entry[1] > best[1] ? entry : best),
    [1, 0],
  );
  return { count, share: rowCount / (rows.length || 1) };
}

/**
 * The separators that can be the one of the list. With links, it is the one
 * that gives the most rows with a link in its own cell. Without links, most
 * rows must have the same number of cells, because a text can have a comma too.
 */
function getSeparators(text: string, getTable: (separator: Separator) => Table): Separator[] {
  const present = SEPARATORS.filter(
    (separator) => separator !== "none" && text.includes(SEPARATOR_MARKS[separator]),
  );
  const count = (separator: Separator, isCounted: (found: FoundAddress[]) => boolean) =>
    getTable(separator).body.filter(
      ({ cells, addresses }) =>
        cells.length > 1 && isCounted(addresses.filter((address) => address !== null)),
    ).length;
  const getBest = (isCounted: (found: FoundAddress[]) => boolean) => {
    const counts = present.map((separator) => count(separator, isCounted));
    const most = Math.max(0, ...counts);
    return most > 0 ? present.filter((_, index) => counts[index] === most) : [];
  };

  const hasColumnHeadings = (separator: Separator) =>
    (getTable(separator).heading?.cells.length ?? 0) > 1;
  const preferHeading = (separators: Separator[]) => {
    const withHeading = separators.filter(hasColumnHeadings);
    return withHeading.length > 0 ? withHeading : separators;
  };

  const own = getBest((found) => found.some(({ name }) => !name));
  // Then a list such as "Table 1: https://example.com, garden".
  const best = own.length > 0 ? own : getBest((found) => found.length > 0);
  // A tab comes from a spreadsheet, and it is never a part of a link.
  if (best.includes("tab")) return ["tab"];
  if (best.length > 0) return preferHeading(best);
  if (present.length === 0) return ["none"];
  if (getTable("none").hasAddresses) return ["none"];

  if (present.includes("tab")) return ["tab"];
  const tables = present.filter((separator) => {
    const usual = getUsualCount(getTable(separator).body);
    return hasColumnHeadings(separator) || (usual.count > 1 && usual.share > 0.5);
  });
  return tables.length > 0 ? preferHeading(tables) : ["none", ...present];
}

/** The columns that can be the content of the codes. */
function getContentColumns({ separator, heading, body }: Table, columnCount: number): number[] {
  const indexes = Array.from({ length: columnCount }, (_, index) => index);
  const headings = indexes.map((index) => heading?.cells[index]?.value ?? "");
  const found = body.flatMap(({ addresses }) => addresses.filter((address) => address !== null));
  const hasFull = found.some(({ isFull }) => isFull);
  const hasOwn = found.some(({ name }) => !name);
  // Next to full links, "blue.html" is not a link, but "example.com/1" is one.
  // A name and a link in one cell is usual only in a list of such cells.
  const isLink = ({ addresses }: Row, index: number) => {
    const address = addresses[index];
    return (
      address &&
      (!hasFull ||
        address.isFull ||
        LINK_HEADING.test(headings[index]) ||
        /^www\.|^[^/]+\.[a-z]{2,}\/./i.test(address.address)) &&
      (!hasOwn || !address.name)
    );
  };
  const counts = indexes.map((index) => body.filter((row) => isLink(row, index)).length);
  const most = Math.max(...counts);
  if (most > 0) {
    const best = counts.indexOf(most);
    // A row with one more comma has its link in another column. A second column
    // with links has them next to the first ones.
    const isSecond = (index: number) =>
      body.filter((row) => isLink(row, index) && isLink(row, best)).length * 2 >= most;
    const columns = indexes.filter((index) => index === best || isSecond(index));
    const pages = columns.filter((index) => !PICTURE_HEADING.test(headings[index]));
    if (pages.length > 0) return pages;
    // "Serial number | Photo": the links are perhaps not for the codes.
    const texts = indexes.filter(
      (index) => !columns.includes(index) && CONTENT_HEADINGS.test(headings[index]),
    );
    return [...texts, ...columns];
  }

  // Only texts. The usual sequence is the name and then the text.
  const named = indexes.filter((index) => CONTENT_HEADINGS.test(headings[index]));
  if (named.length === 1) return named;
  if (columnCount < 3) return [columnCount - 1];
  // Rows with different numbers of cells: the texts have the separator in them.
  if (!heading && separator !== "tab" && getUsualCount(body).share <= 0.5) return [1];
  const columns = indexes.filter(
    (index) =>
      getNameRank(headings[index]) === 0 &&
      body.filter(({ cells }) => cells[index]?.value).length * 2 > body.length,
  );
  return columns.length > 0 ? columns.slice(0, MAX_COLUMNS_TO_ASK) : [1];
}

/** The number of cells after the content that can be more of it. */
function getOpenCount({ cells, addresses }: Row, column: number, separator: Separator): number {
  const content = cells[column];
  if (!content?.value || content.isQuoted || separator === "tab") return 0;
  const address = addresses[column]?.address;
  let last = content;
  let count = 0;
  for (const [index, cell] of cells.slice(column + 1).entries()) {
    if (cell.isQuoted) break;
    // In a list of texts, each separator can be a part of the text. A link has
    // no space.
    if (address && (/^https?:.*\s$/i.test(last.raw) || !canContinue(address, cell.raw.trimEnd()))) {
      break;
    }
    if (cell.value) count = index + 1;
    last = cell;
  }
  return count;
}

/** The possible ends of the content, as `Reading.cellsAfter`. */
function getEnds({ separator, heading, body }: Table, column: number): Reading["cellsAfter"][] {
  const linked = body.filter(({ addresses }) => addresses[column]);
  const isTexts = linked.length === 0;
  const rows = isTexts ? body : linked;
  const open = rows.map((row) => getOpenCount(row, column, separator));
  if (open.every((count) => count === 0)) return ["all"];

  if (isTexts) {
    // "Card 1, Happy birthday, Sara!": the first cell is the name, and the rest
    // can be the text.
    return column === (heading ? heading.cells.length - 1 : 1) ? ["all", 0] : ["all"];
  }

  if (heading) {
    const columnCount = heading.cells.length;
    if (rows.every(({ cells }) => cells.length <= columnCount)) return ["all"];
    const after = Math.max(0, columnCount - column - 1);
    // The link is the last column, and each row has more cells than the heading.
    const isAlwaysMore =
      after === 0 &&
      rows.every((row, index) => open[index] > 0 && open[index] === getFilledCount(row) - column - 1);
    return isAlwaysMore ? [0] : ["all", after];
  }

  const isTable = rows.every(({ cells }) => cells.length === rows[0].cells.length);
  const withNext = rows.filter(({ cells }) => cells[column + 1]?.value);
  const apart = withNext.filter((row) => getOpenCount(row, column, separator) === 0).length;
  if (isTable && apart * 2 > withNext.length) return ["all"];

  const after = rows.map(({ cells }) => cells.length - column - 1);
  const sure = Math.min(...after.map((count, index) => count - open[index]));
  const middle = Array.from({ length: MAX_MIDDLE_ENDS }, (_, index) => sure + index + 1).filter(
    (count) => count <= Math.min(...after) && count < Math.max(...after),
  );
  return ["all", ...middle.reverse(), 0];
}

/** The row with its complete content in one cell. */
export function applyReading(text: string, table: Table, row: Row, reading: Reading): TableRow {
  const { separator, contentColumn: column, cellsAfter } = reading;
  // The answer for the links tells nothing about a text next to them.
  if (cellsAfter === "all" || (table.hasAddresses && !row.addresses[column])) return row;
  const more = Math.min(row.cells.length - column - 1 - cellsAfter, getOpenCount(row, column, separator));
  return more > 0 ? mergeCells(text, row, column, more + 1) : row;
}
