import { describe, expect, it } from "vitest";
import { getReadableContent, MAX_NAME_LENGTH, MAX_ROWS, readList, type ListChoices } from "@/lib/bulk/list";
import { isNumberRange, makeNumberedList } from "@/lib/bulk/numbered-list";
import { splitRows } from "@/lib/bulk/table";

/** "name=content" of each good row. */
function read(text: string, choices?: ListChoices) {
  return readList(text, choices).rows.map(({ name, content }) => `${name}=${content}`);
}

function getProblems(text: string, choices?: ListChoices) {
  return readList(text, choices).wrongRows.map(({ number, problem }) => `${number}: ${problem}`);
}

describe("readList", () => {
  it("reads a name and a link with each usual separator", () => {
    const expected = ["Table 1=https://example.com/1", "Table 2=https://example.com/2"];
    for (const mark of ["\t", ", ", ";", "،", "؛ ", " ", " - ", ": "]) {
      const text = `Table 1${mark}https://example.com/1\nTable 2${mark}https://example.com/2`;
      expect(read(text), JSON.stringify(mark)).toEqual(expected);
    }
  });

  it("keeps an Arabic comma that is a part of a text", () => {
    const text = "Name,Content\nطابعة 1,رقم 23، الدور 3\nطابعة 2,https://example.com/2";
    expect(read(text)).toEqual(["طابعة 1=رقم 23، الدور 3", "طابعة 2=https://example.com/2"]);
    // One row that a person typed with another mark.
    expect(read("طاولة 1, https://example.com/1\nطاولة 2, https://example.com/2\nطاولة 3، https://example.com/3")).toEqual(
      [1, 2, 3].map((number) => `طاولة ${number}=https://example.com/${number}`),
    );
  });

  it("reads a list of links without names", () => {
    expect(read("https://example.com/a\nexample.com/b\n")).toEqual([
      "=https://example.com/a",
      "=https://example.com/b",
    ]);
  });

  it("reads a list of texts, for example serial numbers", () => {
    expect(read("SN-001\nSN-002\n00123")).toEqual(["=SN-001", "=SN-002", "=00123"]);
    expect(readList("SN-001").rows[0].isLink).toBe(false);
  });

  it("reads quotes, two quotes, and separators and line ends in quotes", () => {
    const text = '"Smith, ""Joe""",https://example.com/1\r\n"Two\r\nlines",https://example.com/2\r\n';
    expect(read(text)).toEqual([
      'Smith, "Joe"=https://example.com/1',
      "Two lines=https://example.com/2",
    ]);
  });

  it("reads a quote without its end as a letter, so no row is lost", () => {
    const text = '12" pipe,https://example.com/1\n"Big table,https://example.com/2\nC,https://example.com/3';
    expect(read(text)).toEqual([
      '12" pipe=https://example.com/1',
      '"Big table=https://example.com/2',
      "C=https://example.com/3",
    ]);
  });

  it("goes over empty rows, and keeps the row numbers of the spreadsheet", () => {
    const { rows, wrongRows } = readList("\ufeffA,https://example.com/1\n\n,,\nB,\nC,https://x y");
    expect(rows.map(({ number }) => number)).toEqual([1]);
    expect(wrongRows.map(({ number, problem }) => [number, problem])).toEqual([
      [4, "no-content"],
      [5, "space-in-link"],
    ]);
  });

  it("tells the place of a wrong row in the text", () => {
    const text = "A,https://example.com/1\r\nB,https://\r\nC,https://example.com/3";
    const [{ start, end }] = readList(text).wrongRows;
    expect(text.slice(start, end)).toBe("B,https://");
  });

  it("finds the heading row", () => {
    const text = "Name,URL\nA,https://example.com/1\nB,https://example.com/2";
    expect(readList(text).hasHeading).toBe(true);
    expect(read(text)).toHaveLength(2);
    expect(readList("الاسم\tالرابط\nطاولة 1\thttps://example.com/1").hasHeading).toBe(true);
    expect(readList("Table no.,Page\n1,https://example.com/1\n2,https://example.com/2").hasHeading).toBe(true);
    expect(readList(text, { hasHeading: false }).wrongRows).toMatchObject([
      { number: 1, problem: "text", acceptable: "URL" },
    ]);
  });

  it("does not take a wrong first row for a heading", () => {
    const { hasHeading, wrongRows } = readList("A,https://\nB,https://example.com/2");
    expect(hasHeading).toBe(false);
    expect(wrongRows).toHaveLength(1);
    expect(readList("Room 1,Ahmad\nRoom 2,Sara").hasHeading).toBe(false);
    // A row with a text above rows with links.
    expect(readList("Printer,SN-1\nTable 1,https://example.com/1").rows).toHaveLength(2);
    // The page shows the choice when the first row has only titles.
    expect(readList("Device,Tag\nPrinter,A-1\nScanner,A-2").mayHaveHeading).toBe(true);
    expect(readList("Cup,Red\nBox,Blue\nPen,Green").mayHaveHeading).toBe(false);
  });

  it("finds the columns, and takes the ones that the user chooses", () => {
    const text = "ID;Link;Name\n7;https://example.com/1;Lab\n8;https://example.com/2;Office";
    expect(read(text)).toEqual(["Lab=https://example.com/1", "Office=https://example.com/2"]);
    expect(readList(text).columns).toEqual(["ID", "Link", "Name"]);
    expect(read(text, { nameColumn: 0 })[0]).toBe("7=https://example.com/1");
    expect(read(text, { nameColumn: -1 })[0]).toBe("=https://example.com/1");
    expect(read(text, { contentColumn: 0 })[0]).toBe("Lab=7");
    // The choice is from an earlier list with more columns.
    expect(read("A,https://example.com/1", { nameColumn: 5, contentColumn: 6 })).toEqual([
      "A=https://example.com/1",
    ]);
  });

  it("reads a name and a text without a link", () => {
    expect(read("Printer\tSN-001\nScanner\tSN-002")).toEqual(["Printer=SN-001", "Scanner=SN-002"]);
    // One row with another number of commas: these are texts with commas.
    expect(read("Ahmad, Sara\nOmar")).toEqual(["=Ahmad, Sara", "=Omar"]);
  });

  it("adds https:// only when the user permits it", () => {
    const list = readList("A,example.com/1\nB,https://example.com/2");
    expect(list.bareLinkCount).toBe(1);
    expect(list.rows[0]).toMatchObject({ content: "https://example.com/1", isLink: true });
    const asText = readList("A,example.com/1", { addHttps: false });
    expect(asText.rows[0]).toMatchObject({ content: "example.com/1", isLink: false });
    // The user can still change it back.
    expect(asText.bareLinkCount).toBe(1);
    // An email address and a file name are texts.
    expect(read("A,name@example.com\nB,menu.pdf")).toEqual(["A=name@example.com", "B=menu.pdf"]);
  });

  it("keeps other codes, for example Wi-Fi and phone numbers, as they are", () => {
    const wifi = "WIFI:T:WPA;S:Guest;P:secret123;;";
    expect(read(`Lobby\t${wifi}\nOffice\ttel:+966501234567`)).toEqual([
      `Lobby=${wifi}`,
      "Office=tel:+966501234567",
    ]);
  });

  it("writes an address with Arabic letters in ASCII, and shows it with its letters", () => {
    const [row] = readList("القائمة\thttps://example.com/قائمة").rows;
    expect(row.content).toBe("https://example.com/%D9%82%D8%A7%D8%A6%D9%85%D8%A9");
    expect(getReadableContent(row)).toBe("https://example.com/قائمة");
  });

  it("removes the hidden direction marks of a copied text", () => {
    expect(read("\u200fطاولة 1\u200f\t\u202ahttps://example.com/1\u202c")).toEqual([
      "طاولة 1=https://example.com/1",
    ]);
  });

  it("leaves out a repeated row, but not the same link with another name", () => {
    const text = "A,https://example.com\nA,https://example.com\nB,https://example.com\nA,https://example.com/2";
    const { rows, wrongRows, sameNameCount } = readList(text);
    expect(rows.map(({ name }) => name)).toEqual(["A", "B", "A"]);
    expect(wrongRows).toMatchObject([{ number: 2, problem: "repeated", sameAs: 1 }]);
    expect(sameNameCount).toBe(1);
    expect(new Set(rows.map(({ key }) => key)).size).toBe(3);
  });

  it("reports links that are not correct", () => {
    expect(getProblems("A,https://\nB,http://a b.com\nC,https://localhost\nD,https://example.com")).toEqual([
      "1: not-a-link",
      "2: space-in-link",
      "3: not-a-link",
    ]);
  });

  it("reports a content that does not fit in one code", () => {
    const { rows, wrongRows } = readList(`A\t${"x".repeat(50)}\nB\t${"ب".repeat(26)}\nC\tok`, {}, 50);
    expect(rows.map(({ name }) => name)).toEqual(["A", "C"]);
    expect(wrongRows).toMatchObject([{ number: 2, problem: "too-long" }]);
  });

  it("reads the first rows of a list that is too long, and tells the number", () => {
    const text = Array.from({ length: MAX_ROWS + 20 }, (_, index) => `Item ${index}`).join("\n");
    const { rows, totalCount } = readList(text);
    expect(rows).toHaveLength(MAX_ROWS);
    expect(totalCount).toBe(MAX_ROWS + 20);
  });

  it("makes a long name as short as the account can save, without a half letter", () => {
    const getName = (name: string) => readList(`${name}\thttps://example.com`).rows[0].name;
    expect(getName("م".repeat(300))).toBe("م".repeat(MAX_NAME_LENGTH));
    expect(getName(`${"x".repeat(MAX_NAME_LENGTH - 1)}👍`)).toBe("x".repeat(MAX_NAME_LENGTH - 1));
  });

  it("reads an empty text", () => {
    expect(readList("")).toMatchObject({ rows: [], wrongRows: [], totalCount: 0 });
    expect(readList(" \n\t\n")).toMatchObject({ rows: [], wrongRows: [], totalCount: 0 });
  });

  it("reads a large list in a short time", () => {
    const text = Array.from({ length: 20_000 }, (_, i) => `"Item, ${i}",https://example.com/${i}`).join("\n");
    const start = performance.now();
    expect(readList(text).rows).toHaveLength(MAX_ROWS);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});

describe("texts in a list of links", () => {
  const text = "A,https://example.com/1\nB,https://example.com/2\nC,SN-1\nD,htps://example.com/4";

  it("have no code before the user accepts them", () => {
    const { rows, wrongRows } = readList(text);
    expect(rows.map(({ name }) => name)).toEqual(["A", "B"]);
    expect(wrongRows).toMatchObject([
      { number: 3, problem: "text", acceptable: "SN-1" },
      { number: 4, problem: "link-error", acceptable: "htps://example.com/4" },
    ]);
    const texts = wrongRows.map(({ acceptable }) => acceptable!);
    expect(read(text, { texts })).toEqual([
      "A=https://example.com/1",
      "B=https://example.com/2",
      "C=SN-1",
      "D=htps://example.com/4",
    ]);
    // A later row needs its own answer.
    expect(getProblems(`${text}\nE,htps://example.com/5`, { texts })).toEqual(["5: link-error"]);
  });

  it("need no answer when most rows are texts", () => {
    expect(read("A,SN-1\nB,SN-2\nC,https://example.com/3")).toHaveLength(3);
    // The user said that these are texts.
    expect(read("A,https://example.com/1\nB,https://example.com/2\nC,example.com", { addHttps: false })).toHaveLength(3);
  });
});

describe("quotes", () => {
  it("tell the user about rows that one quote joins", () => {
    const text = '"B,https://example.com/1\nC,https://example.com/2\nPipe 5",https://example.com/3';
    const { rows, joinedRows } = readList(text);
    expect(rows).toHaveLength(1);
    expect(joinedRows).toEqual([{ number: 1, lineCount: 3, start: 0, end: text.length }]);
    // More than one line in a cell is usual for a name and for a contact.
    expect(readList('"Room 1\nGround floor",https://example.com/1').joinedRows).toEqual([]);
    const contact = "BEGIN:VCARD\nN:Ali;Sara\nURL:https://example.com\nEND:VCARD";
    expect(readList(`Sara;"${contact}"`).joinedRows).toEqual([]);
  });
});

describe("splitRows", () => {
  it("splits each place of the text one time", () => {
    const rows = splitRows('a,b\r\n\r\n"c\nd", e \rf', "comma");
    expect(rows.map(({ cells }) => cells.map(({ value }) => value))).toEqual([
      ["a", "b"],
      ["c\nd", "e"],
      ["f"],
    ]);
    // The empty row counts.
    expect(rows.map(({ number }) => number)).toEqual([1, 3, 4]);
    expect(splitRows("a\n\nb\nc", "none", 2)).toHaveLength(2);
  });

  it("removes characters that a database and a file name do not permit", () => {
    const [{ cells }] = splitRows("a\u0000b\u0007\ud83d,\u200f\u202aطاولة\u202c", "comma");
    expect(cells.map(({ value }) => value)).toEqual(["ab", "طاولة"]);
  });
});

describe("makeNumberedList", () => {
  const list = { name: "Table", link: "https://example.com/menu?table={n}", from: 1, to: 25 };

  it("makes one row for each number", () => {
    const rows = read(makeNumberedList(list));
    expect(rows).toHaveLength(25);
    expect(rows[0]).toBe("Table 1=https://example.com/menu?table=1");
    expect(rows[24]).toBe("Table 25=https://example.com/menu?table=25");
  });

  it("puts the number where the user wants it", () => {
    expect(read(makeNumberedList({ ...list, name: "طاولة {n} أ", from: 7, to: 7 }))).toEqual([
      "طاولة 7 أ=https://example.com/menu?table=7",
    ]);
  });

  it("uses the separator of the list that gets the rows", () => {
    const row = makeNumberedList({ ...list, name: "Table {n}, garden", to: 1 }, "comma");
    expect(row).toBe('"Table 1, garden", https://example.com/menu?table=1');
    expect(read(`Bar, https://example.com/bar\n${row}`)).toHaveLength(2);
  });

  it("permits only a range that fits in one list", () => {
    expect(isNumberRange(1, 25)).toBe(true);
    expect(isNumberRange(0, MAX_ROWS - 1)).toBe(true);
    expect(isNumberRange(1, MAX_ROWS + 1)).toBe(false);
    expect(isNumberRange(5, 4)).toBe(false);
    expect(isNumberRange(1, Number.NaN)).toBe(false);
    expect(isNumberRange(1.5, 3)).toBe(false);
  });
});
