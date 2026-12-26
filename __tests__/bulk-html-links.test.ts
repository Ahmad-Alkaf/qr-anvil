import { describe, expect, it } from "vitest";
import { findHiddenLinks } from "@/lib/bulk/html-links";
import { readList } from "@/lib/bulk/list";
import { parseHtml } from "./helpers/html";

const E = "https://example.com";
/** The list, "lost" when the page cannot use the links, or null without links. */
const show = (plain: string, html: string) => {
  const hidden = findHiddenLinks(plain, html, parseHtml);
  return hidden && (hidden.list ?? "lost");
};
const read = (list: string | null) =>
  readList(list ?? "").rows.map(({ name, content }) => `${name}=${content}`);

/** A cell: its text, or its text and the link behind it. */
type Cell = string | [text: string, link: string];
const getText = (cell: Cell) => (typeof cell === "string" ? cell : cell[0]);
const toPlain = (rows: Cell[][], end = "\n") => rows.map((row) => row.map(getText).join("\t")).join(end);
const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** The HTML text of Excel for Windows. */
function toExcel(rows: Cell[][]) {
  const cells = (row: Cell[]) =>
    row
      .map((cell) =>
        typeof cell === "string"
          ? `  <td class=xl65 width=87 style='width:65pt'>${escape(cell)}</td>`
          : `  <td class=xl66 width=87 style='width:65pt'><a href="${escape(cell[1])}"><span\n  style='font-size:11.0pt'>${escape(cell[0])}</span></a></td>`,
      )
      .join("\r\n");
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"\r\nxmlns="http://www.w3.org/TR/REC-html40">\r\n<head>\r\n<meta http-equiv=Content-Type content="text/html; charset=utf-8">\r\n<meta name=Generator content="Microsoft Excel 15">\r\n<link id=Main-File rel=Main-File href="file:///C:/Temp/clip.htm">\r\n<style>\r\n<!--table\r\n\t{mso-displayed-decimal-separator:"\\.";}\r\na:visited\r\n\t{color:#954F72;}\r\n-->\r\n</style>\r\n</head>\r\n<body link="#0563C1" vlink="#954F72">\r\n<table border=0 cellpadding=0 cellspacing=0 width=174>\r\n<!--StartFragment-->\r\n <col width=87 span=2 style='width:65pt'>\r\n${rows.map((row) => ` <tr height=20 style='height:15.0pt'>\r\n${cells(row)}\r\n </tr>`).join("\r\n")}\r\n<!--EndFragment-->\r\n</table>\r\n</body>\r\n</html>`;
}

/** The HTML text of Google Sheets. */
function toSheets(rows: Cell[][]) {
  const cells = (row: Cell[]) =>
    row
      .map((cell) =>
        typeof cell === "string"
          ? `<td style="overflow:hidden;padding:2px 3px 2px 3px;" data-sheets-value="{&quot;1&quot;:2,&quot;2&quot;:&quot;x&quot;}">${escape(cell)}</td>`
          : `<td style="text-decoration:underline;color:#1155cc;" data-sheets-hyperlink="${escape(cell[1])}"><a class="in-cell-link" target="_blank" href="${escape(cell[1])}">${escape(cell[0])}</a></td>`,
      )
      .join("");
  return `<meta charset='utf-8'><style type="text/css"><!--td {border: 1px solid #cccccc;}--></style><google-sheets-html-origin><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1" data-sheets-root="1"><colgroup><col width="100"/><col width="100"/></colgroup><tbody>${rows.map((row) => `<tr style="height:21px;">${cells(row)}</tr>`).join("")}</tbody></table>`;
}

describe.each([["Excel", toExcel], ["Google Sheets", toSheets]])("a paste from %s", (_, toHtml) => {
  const paste = (rows: Cell[][]) => show(toPlain(rows), toHtml(rows));

  it("shows the links in the place of a word that is always the same", () => {
    const list = paste([
      ["Item", "Manual"],
      ["Pump 1", ["Open", `${E}/1?a=1&b=2`]],
      ["Pump 2", ["Open", `${E}/2`]],
    ]);
    expect(list).toBe(`Item\tManual\nPump 1\t${E}/1?a=1&b=2\nPump 2\t${E}/2`);
    expect(read(list)).toEqual([`Pump 1=${E}/1?a=1&b=2`, `Pump 2=${E}/2`]);
  });

  it("keeps the words that can be the names", () => {
    const only = paste([[["Pump 1", `${E}/1`]], [["Pump 2", `${E}/2`]]]);
    expect(only).toBe(`Pump 1\t${E}/1\nPump 2\t${E}/2`);
    const first = paste([[["Café", `${E}/1`], "Riyadh"], [["Bar", `${E}/2`], "Jeddah"]]);
    expect(read(first)).toEqual([`Café=${E}/1`, `Bar=${E}/2`]);
    const second = paste([["No.", "Name"], ["1", ["Pump 1", `${E}/1`]], ["2", ["Pump 2", `${E}/2`]]]);
    expect(read(second)).toEqual([`Pump 1=${E}/1`, `Pump 2=${E}/2`]);
    expect(read(paste([["Pump 1", ["Open", `${E}/1`]]]))).toEqual([`Pump 1=${E}/1`]);
    // Without another column, the word is all that the user has.
    expect(paste([[["Open", `${E}/1`]], [["Open", `${E}/2`]]])).toBe(`Open\t${E}/1\nOpen\t${E}/2`);
  });

  it("asks when two columns have links", () => {
    const list = paste([
      ["Name", "Website", "Menu"],
      ["A", ["Visit", `${E}/a`], ["PDF", `${E}/a.pdf`]],
      ["B", ["Visit", `${E}/b`], ["PDF", `${E}/b.pdf`]],
    ]);
    expect(readList(list!).question?.options.map(({ heading }) => heading)).toEqual(["Website", "Menu"]);
  });

  it("keeps a row whose cell has no link", () => {
    const list = paste([["A", ["Open", `${E}/1`]], ["B", "no page"], ["C", ["Open", `${E}/3`]]]);
    expect(list).toBe(`A\t${E}/1\nB\tno page\nC\t${E}/3`);
    expect(readList(list!).wrongRows).toMatchObject([{ number: 2, problem: "text" }]);
  });

  it("knows a cell over two columns or two rows", () => {
    const plain = `Floor 1\t\tMenu\nHall\tA\tOpen\n\tB\tOpen`;
    const html = toHtml([["Floor 1", "Menu"], ["Hall", "A", ["Open", `${E}/a`]], ["B", ["Open", `${E}/b`]]])
      .replace(/<td([^>]*>Floor 1)/, "<td colspan=2$1")
      .replace(/<td([^>]*>Hall)/, "<td rowspan=2$1");
    expect(show(plain, html)).toBe(`Floor 1\t\tMenu\nHall\tA\t${E}/a\n\tB\t${E}/b`);
  });

  it("does not change a paste without hidden links", () => {
    const sames: Cell[][][] = [
      [["A", `${E}/1`], ["B", `${E}/2`]],
      // The program makes a link of each address, also of a short one.
      [["A", [`${E}/1`, `${E}/1`]], ["B", ["shop.example.org", "https://shop.example.org/"]]],
      [["A", ["sara@example.com", "mailto:sara@example.com"]]],
      // Another column has the link.
      [["A", ["Open", `${E}/1`], `${E}/1`], ["B", ["Open", `${E}/2`], `${E}/2`]],
    ];
    for (const rows of sames) expect(paste(rows), toPlain(rows)).toBeNull();
  });
});

describe("another HTML text", () => {
  const rows: Cell[][] = [["A", ["Open", `${E}/1`]], ["B", ["Open", `${E}/2`]]];

  it("is not used when it has another text than the plain text", () => {
    expect(show("A\tView\nB\tView", toExcel(rows))).toBe("lost");
    // A program can leave out a hidden row in only one of the two.
    expect(show("B\tOpen", toExcel(rows))).toBe("lost");
    expect(show("A\tOpen\nB\tOpen\nC\tOpen", toExcel(rows))).toBe("lost");
    expect(show("A\tOpen", `<p>A <a href="${E}/1">Open</a></p>`)).toBe("lost");
    expect(show("A\tOpen", "")).toBeNull();
  });

  it("is not used for a cell with two links", () => {
    const html = `<table><tr><td>A</td><td><a href="${E}/en">Menu</a> <a href="${E}/ar">Arabic</a></td></tr></table>`;
    expect(show("A\tMenu Arabic", html)).toBe("lost");
  });

  it("is not a problem when it has no hidden links", () => {
    expect(show(`A ${E}/1`, `<p>A <a href="${E}/1">${E}/1</a></p>`)).toBeNull();
    expect(show(`A ${E}/1`, `<p><a href="${E}/1">A</a> ${E}/1</p>`)).toBeNull();
    expect(show("A Open", '<p>A <a href="#open">Open</a> <a href="javascript:open()">Open</a></p>')).toBeNull();
  });

  it("does not stop the page with a cell over very many rows", () => {
    const html = `<table>${`<tr>${'<td rowspan="60000" colspan="1000"></td>'.repeat(3)}<td><a href="${E}">Open</a></td></tr>`.repeat(3000)}</table>`;
    const start = performance.now();
    expect(show("Open\n".repeat(3000), html)).toBe("lost");
    expect(performance.now() - start).toBeLessThan(3000);
  });

  it("shows the complete link of a short address", () => {
    const html = `<table><tr><td>A</td><td><a href="${E}/menu/1234">example.com/menu/…</a></td></tr></table>`;
    expect(show("A\texample.com/menu/…", html)).toBe(`A\t${E}/menu/1234`);
  });

  it("is read with the line ends and the quotes of the plain text", () => {
    expect(show('A\t"Open\r\nhere"\r\n\r\n', `<table><tr><td>A</td><td><a href=${E}/1>Open<br>here</a></td></tr></table>`)).toBe(
      `A\t"Open\r\nhere"\t${E}/1`,
    );
  });
});

/** In the plain text of a web page, each line of a cell is a new row. */
describe("a table of a web page", () => {
  const icon = '<img src="icon.png" alt="">';
  const toHtml = (cells: string[][]) =>
    `<table>${cells.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("\n")}</table>`;

  it.each([
    ["a line end", "Table 2<br>Garden", "Table 2\nGarden"],
    ["two paragraphs", "<p>Table 2</p><p>Garden</p>", "Table 2\n\nGarden"],
    ["two parts", "<div>Table 2</div><div>Garden</div>", "Table 2\nGarden"],
  ])("gives each name its own link, also with %s in a name", (_, name, text) => {
    for (const word of ["", "Open"]) {
      const html = toHtml([
        ["Table 1", `<a href="${E}/1">${word || icon}</a>`],
        [name, `<a href="${E}/2">${word || icon}</a>`],
        ["Table 3", `<a href="${E}/3">${word || icon}</a>`],
      ]);
      const list = show(`Table 1\t${word}\n${text}\t${word}\nTable 3\t${word}`, html);
      expect(read(list)).toEqual([`Table 1=${E}/1`, `Table 2 Garden=${E}/2`, `Table 3=${E}/3`]);
    }
  });

  it("reads a table with photos", () => {
    const photo = (text: string) => `<img src="1.jpg" alt="${text}">`;
    const html = toHtml([
      [photo("Our shop"), "", "", ""],
      ["Image", "Product", "Price", "Shop page"],
      [photo("A red cup on a table"), "Cup", "$5", `<a href="${E}/cup">View</a>`],
      [photo("A box"), "Box", "$7", `<a href="${E}/box">View</a>`],
    ]);
    const withPhotos = "Our shop\t\t\t\nImage\tProduct\tPrice\tShop page\nA red cup on a table\tCup\t$5\tView\nA box\tBox\t$7\tView";
    const withoutPhotos = "\t\t\t\nImage\tProduct\tPrice\tShop page\n\tCup\t$5\tView\n\tBox\t$7\tView";
    // Nobody sees the description of a photo, so it is not a name.
    for (const plain of [withPhotos, withoutPhotos]) {
      const list = show(plain, html);
      expect(list).toBe(`Image\tProduct\tPrice\tShop page\n\tCup\t$5\t${E}/cup\n\tBox\t$7\t${E}/box`);
      expect(read(list)).toEqual([`Cup=${E}/cup`, `Box=${E}/box`]);
    }
    expect(show(withPhotos.replace("A box", "A bag"), html)).toBe("lost");
  });

  it("reads a picture with a description as the link", () => {
    const open = (page: string) => `<a href="${E}/${page}"><img src="open.svg" alt="Open"></a>`;
    const list = show("Pump 1\tOpen\nPump 2\tOpen", toHtml([["Pump 1", open("1")], ["Pump 2", open("2")]]));
    expect(list).toBe(`Pump 1\t${E}/1\nPump 2\t${E}/2`);
  });

  it("does not look at the kind of the quotes", () => {
    const html = toHtml([["“Big” table", `<a href="${E}/1">Open</a>`], ["Bar", `<a href="${E}/2">Open</a>`]]);
    expect(read(show('"Big" table\tOpen\nBar\tOpen', html))).toEqual([`"Big" table=${E}/1`, `Bar=${E}/2`]);
  });

  it("can have links only", () => {
    const html = toHtml([[`<a href="${E}/1">${icon}</a>`], [`<a href="${E}/2">${icon}</a>`]]);
    expect(show("\n", html)).toBe(`${E}/1\n${E}/2`);
  });

  it("keeps the text of the user when the rows agree", () => {
    const html = toHtml([["Table  1", `<a href="${E}/1">Open</a>`]]);
    expect(show("Table  1\tOpen", html)).toBe(`Table  1\tOpen\t${E}/1`);
  });
});
