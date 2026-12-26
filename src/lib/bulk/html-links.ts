import { removeDirectionMarks } from "@/lib/ar/input";
import { findAddress } from "./address";
import { joinCells, splitRows } from "./table";

/**
 * A cell of a spreadsheet can have a link behind a word, for example "Open".
 * The plain text of a paste has only the word, and a code of it opens nothing.
 * The HTML text of the same paste has the link.
 */

/** The document has no scripts that run, and it never goes into the page. */
const parseHtml = (html: string) => new DOMParser().parseFromString(html, "text/html");

/**
 * The pasted text with the links that are only in its HTML text, or null when
 * there are none. When all links of a column have the same word, the link comes
 * in its place. Other words can be the names, so the link gets its own column.
 */
export function showHiddenLinks(plain: string, html: string, parse = parseHtml): string | null {
  // Most pastes have no link in the HTML text.
  if (!/<a\s|data-sheets-hyperlink/i.test(html)) return null;
  const table = getTable(parse(html));
  const rows = splitRows(plain, "tab").map(({ cells }) => cells.map(({ value }) => value));

  /** The links of each column, by the row. */
  const columns = new Map<number, Map<number, string>>();
  for (const [y, row] of table.entries()) {
    for (const [x, cell] of row.entries()) {
      if (!cell?.link || findAddress(cell.text) || plain.includes(cell.link)) continue;
      // The two texts must have the same cells.
      if (getLetters(rows[y]?.[x] ?? "") !== getLetters(cell.text)) return null;
      columns.set(x, (columns.get(x) ?? new Map<number, string>()).set(y, cell.link));
    }
  }
  if (columns.size === 0) return null;

  const isName = (text: string, x: number, y: number) =>
    text !== "" && !findAddress(text) && !columns.get(x)?.has(y);
  /** The columns whose word tells nothing: "Open", "Open", "Open". */
  const replaced = [...columns].filter(([column, links]) => {
    const words = new Set([...links.keys()].map((y) => rows[y][column]));
    const hasNames = rows.some((row, y) => row.some((text, x) => x !== column && isName(text, x, y)));
    return links.size > 1 && words.size === 1 && hasNames;
  });
  return rows
    .map((row, y) =>
      row.flatMap((text, x) => {
        const link = columns.get(x)?.get(y);
        if (!columns.has(x)) return [text];
        return replaced.some(([column]) => column === x) ? [link ?? text] : [text, link ?? ""];
      }),
    )
    .map((cells) => joinCells(cells, "tab"))
    .join("\n");
}

interface HtmlCell {
  text: string;
  link: string | null;
}

/** The rows with a text. A cell over two columns or rows has empty cells after
 * it, as in the plain text. */
function getTable(document: Document): (HtmlCell | undefined)[][] {
  const table: (HtmlCell | undefined)[][] = [];
  const rows = document.querySelectorAll("tr");
  for (const [y, row] of rows.entries()) {
    const cells = (table[y] ??= []);
    let x = 0;
    for (const cell of row.cells) {
      while (x in cells) x++;
      for (let down = 0; down < cell.rowSpan && y + down < rows.length; down++) {
        for (let right = 0; right < cell.colSpan; right++) {
          (table[y + down] ??= [])[x + right] =
            down + right === 0 ? { text: cell.textContent ?? "", link: getLink(cell) } : undefined;
        }
      }
    }
  }
  return table.filter((cells) => cells.some((cell) => getLetters(cell?.text ?? "")));
}

/** Google Sheets writes the link also in an attribute of the cell. */
function getLink(cell: HTMLTableCellElement): string | null {
  const links = [
    cell.getAttribute("data-sheets-hyperlink"),
    ...Array.from(cell.querySelectorAll("a"), (link) => link.getAttribute("href")),
  ].filter((link) => link !== null && /^https?:\/\/\S+$/i.test(link));
  // With two different links in one cell, the page cannot know the correct one.
  return new Set(links).size === 1 ? links[0] : null;
}

function getLetters(text: string): string {
  return removeDirectionMarks(text).replace(/\s+/g, "");
}
