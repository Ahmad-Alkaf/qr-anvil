import { removeDirectionMarks } from "@/lib/ar/input";
import { findAddress } from "./address";
import { joinCells, splitRows } from "./table";

/**
 * A cell of a spreadsheet or a web page can have a link behind a word or a
 * picture, for example "Open". The plain text of a paste has only the word, and
 * a code of it opens nothing. The HTML text of the same paste has the link.
 */
export interface HiddenLinks {
  /** The pasted text with the links, or null when their places are not sure. */
  list: string | null;
}

/** The document has no scripts that run, and it never goes into the page. */
const parseHtml = (html: string) => new DOMParser().parseFromString(html, "text/html");

/**
 * Finds the links that are only in the HTML text of a paste. When all links of a
 * column have the same word, the link comes in its place. Other words can be the
 * names, so the link gets its own column.
 */
export function findHiddenLinks(plain: string, html: string, parse = parseHtml): HiddenLinks | null {
  // Most pastes have no link in the HTML text.
  if (!/<a\s|data-sheets-hyperlink/i.test(html)) return null;
  const document = parse(html);
  const shownLinks = new Set(plain.split(/[\s"]+/));
  const isHidden = ({ text, link }: HtmlCell) =>
    link !== null && !shownLinks.has(link) && (!findAddress(text) || text.endsWith("…"));
  if (!Array.from(document.querySelectorAll("a, td"), getCell).some(isHidden)) return null;

  const allRows = getTable(document);
  const plainRows = splitRows(plain, "tab").map(({ cells }) => cells.map(({ value }) => value));
  const letters = getLetters(plainRows.flat().join(""));
  const hasLetters = (part: "text" | "textWithPictures") =>
    getLetters(allRows.flatMap((row) => row.map((cell) => cell?.[part] ?? "")).join("")) === letters;
  if (!hasLetters("text") && !hasLetters("textWithPictures")) return { list: null };
  const table = allRows.filter((cells) => cells.some((cell) => cell?.text || cell?.link));
  const htmlRows = table.map((row) => Array.from(row, (cell) => cell?.text ?? ""));
  // In the plain text of a web page, a cell with two lines looks like two rows.
  // Then only the HTML text has the correct rows.
  const isSameTable = getKey(htmlRows) === getKey(plainRows);
  const rows = isSameTable ? plainRows : htmlRows;

  /** The links of each column, by the row. */
  const columns = new Map<number, Map<number, string>>();
  for (const [y, row] of table.entries()) {
    for (const [x, cell] of row.entries()) {
      if (!cell?.link || !isHidden(cell)) continue;
      columns.set(x, (columns.get(x) ?? new Map<number, string>()).set(y, cell.link));
    }
  }
  if (columns.size === 0) return { list: null };

  const isName = (text: string, x: number, y: number) =>
    text !== "" && !findAddress(text) && !columns.get(x)?.has(y);
  /** The columns whose text tells nothing: "", "example.com/…", or the same
   * word next to each name. */
  const replaced = [...columns].filter(([column, links]) => {
    const words = new Set([...links.keys()].map((y) => rows[y][column]));
    if ([...words].every((word) => !word || findAddress(word)?.name === "")) return true;
    const hasNames = rows.some((row, y) => row.some((text, x) => x !== column && isName(text, x, y)));
    return words.size === 1 && links.size > 1 && hasNames;
  });
  const list = rows
    .map((row, y) =>
      row.flatMap((text, x) => {
        const link = columns.get(x)?.get(y);
        if (!columns.has(x)) return [text];
        return replaced.some(([column]) => column === x) ? [link ?? text] : [text, link ?? ""];
      }),
    )
    .map((cells) => joinCells(cells, "tab"))
    .join("\n");
  return { list };
}

interface HtmlCell {
  /** Without the descriptions of the pictures. Nobody sees them on the page, so
   * they are not names for the codes. */
  text: string;
  /** A browser writes the descriptions into the plain text. */
  textWithPictures: string;
  link: string | null;
}

/** A table with cells over very many rows needs too much time. */
const MAX_CELLS = 100_000;

/** A cell over two columns or rows has empty cells after it, as in the plain text
 * of a spreadsheet. */
function getTable(document: Document): (HtmlCell | undefined)[][] {
  const table: (HtmlCell | undefined)[][] = [];
  const rows = document.querySelectorAll("tr");
  let count = 0;
  for (const [y, row] of rows.entries()) {
    const cells = (table[y] ??= []);
    let x = 0;
    for (const cell of row.cells) {
      while (x in cells) x++;
      for (let down = 0; down < cell.rowSpan && y + down < rows.length; down++) {
        for (let right = 0; right < cell.colSpan; right++) {
          if (++count > MAX_CELLS) return [];
          (table[y + down] ??= [])[x + right] = down + right === 0 ? getCell(cell) : undefined;
        }
      }
    }
  }
  return table;
}

function getCell(element: Element): HtmlCell {
  const text = getText(element).replace(/\s+/g, " ").trim();
  const links = [element, ...element.querySelectorAll("a")]
    // Google Sheets writes the link also in an attribute of the cell.
    .flatMap((node) => ["href", "data-sheets-hyperlink"].map((name) => node.getAttribute(name)))
    .filter((link) => link !== null && /^https?:\/\/\S+$/i.test(link));
  // With two different links in one cell, the page cannot know the correct one.
  const link = new Set(links).size === 1 ? links[0] : null;
  return { text, textWithPictures: getText(element, true), link };
}

/** The text with a space for each new line. */
function getText(node: Node, hasPictures = false): string {
  if (node.nodeName === "#text") return node.nodeValue ?? "";
  if (node.nodeName === "IMG" && hasPictures) return (node as Element).getAttribute("alt") ?? "";
  const text = Array.from(node.childNodes, (child) => getText(child, hasPictures)).join("");
  return /^(?:BR|DIV|P|LI)$/.test(node.nodeName) ? ` ${text} ` : text;
}

/** Without the spaces and the quotes, which the plain text can have or not. */
function getLetters(text: string): string {
  return removeDirectionMarks(text).replace(/[\s"“”„«»]+/g, "");
}

function getKey(rows: string[][]): string {
  return JSON.stringify(rows.map((cells) => cells.map(getLetters)));
}
