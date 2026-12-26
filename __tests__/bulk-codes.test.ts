import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLevel, makeListCsv, type ListHeadings } from "@/lib/bulk/code-files";
import { loadMatrixMaker } from "@/lib/bulk/code-matrix";
import { getMaxBytes, getSquareCount, isWideEnough, type CodeLevel } from "@/lib/bulk/code-size";
import { getCodeDrawing, getPngSide, toSvg, type CodeLogo } from "@/lib/bulk/draw-code";
import { getLabelText, repeatEntries, type CodeEntry } from "@/lib/bulk/labels";
import { readList } from "@/lib/bulk/list";
import { decodeQRImage } from "./helpers/decode-qr";
import { svgDomGlobals } from "./helpers/svg-dom";

beforeEach(() => {
  for (const [name, value] of Object.entries(svgDomGlobals)) vi.stubGlobal(name, value);
});
afterEach(() => vi.unstubAllGlobals());

const HEADINGS: ListHeadings = {
  file: "File",
  name: "Name",
  content: "Content",
  shortLink: "Short link",
};

async function getLogo(width: number, height: number): Promise<CodeLogo> {
  const image = await sharp({ create: { width, height, channels: 3, background: "#c45b28" } })
    .png()
    .toBuffer();
  return { image: `data:image/png;base64,${image.toString("base64")}`, width, height };
}

describe("the codes of a list", () => {
  it("can be read, with each kind of content, color, and logo", async () => {
    const makeMatrix = await loadMatrixMaker();
    const contents = [
      "https://example.com/menu?table=1",
      "https://qr-anvil.com/r/abcd1234",
      "طاولة رقم ١٢",
      "WIFI:T:WPA;S:Guest;P:secret123;;",
      "7",
      "0123456789",
      `https://example.com/${"x".repeat(400)}`,
    ];
    const logos = [null, await getLogo(40, 40), await getLogo(90, 30), await getLogo(20, 60)];
    for (const content of contents) {
      for (const logo of logos) {
        const design = { color: "#1d4ed8", logo };
        const drawing = getCodeDrawing(makeMatrix(content, getLevel(design)), logo);
        const svg = toSvg(drawing, design, getPngSide(drawing.side));
        expect(await decodeQRImage(Buffer.from(svg)), content).toBe(content);
      }
    }
  });

  it("has a white border of 4 squares and whole pixels", async () => {
    const makeMatrix = await loadMatrixMaker();
    const drawing = getCodeDrawing(makeMatrix("https://example.com", "M"), null);
    expect(Math.min(...drawing.bars.map(({ x }) => x))).toBe(4);
    expect(Math.min(...drawing.bars.map(({ y }) => y))).toBe(4);
    expect(Math.max(...drawing.bars.map(({ x, width }) => x + width))).toBe(drawing.side - 4);
    expect(getPngSide(drawing.side) % drawing.side).toBe(0);
    expect(getPngSide(drawing.side)).toBeGreaterThanOrEqual(1000);
  });

  it("keeps the squares away from the logo", async () => {
    const makeMatrix = await loadMatrixMaker();
    const drawing = getCodeDrawing(makeMatrix("https://example.com", "H"), await getLogo(80, 40));
    const logo = drawing.logo!;
    expect(logo.width / logo.height).toBeCloseTo(2);
    for (const { x, y, width } of drawing.bars) {
      const isBeside =
        x >= logo.x + logo.width + 1 ||
        x + width <= logo.x - 1 ||
        y >= logo.y + logo.height + 1 ||
        y + 1 <= logo.y - 1;
      expect(isBeside).toBe(true);
    }
  });
});

describe("getSquareCount", () => {
  it("is the number of the QR library, also at the limit of a size", async () => {
    const makeMatrix = await loadMatrixMaker();
    for (const level of ["M", "H"] as CodeLevel[]) {
      let size = 0;
      let previous = 0;
      // One length on each side of each limit up to version 12.
      for (let length = 1; length <= (level === "M" ? 290 : 160); length++) {
        const count = getSquareCount("a".repeat(length), level)!;
        if (count === previous && length % 25) continue;
        previous = count;
        size = makeMatrix("a".repeat(length), level).size;
        expect(count, `${level} ${length}`).toBe(size);
        if (length > 1) {
          expect(getSquareCount("a".repeat(length - 1), level)).toBe(
            makeMatrix("a".repeat(length - 1), level).size,
          );
        }
      }
    }
  });

  it("knows the longest content", async () => {
    const makeMatrix = await loadMatrixMaker();
    for (const level of ["M", "H"] as CodeLevel[]) {
      const max = getMaxBytes(level);
      expect(makeMatrix("a".repeat(max), level).size).toBe(177);
      expect(getSquareCount("a".repeat(max), level)).toBe(177);
      expect(getSquareCount("a".repeat(max + 1), level)).toBeNull();
      expect(() => makeMatrix("a".repeat(max + 1), level)).toThrow();
    }
  });

  it("counts the bytes of Arabic letters", () => {
    expect(getSquareCount("ب".repeat(7), "M")).toBe(21);
    expect(getSquareCount("ب".repeat(8), "M")).toBe(25);
  });

  it("finds a code that is too small for a camera", () => {
    expect(isWideEnough(25, 20)).toBe(true);
    expect(isWideEnough(45, 20)).toBe(false);
  });
});

describe("the files of a list", () => {
  const texts = ['SN "7", blue'];
  const { rows } = readList(
    'Table 1\thttps://example.com/1\n\tSN "7", blue\nطاولة\thttps://example.com/قلم',
    { texts },
  );
  const entries: CodeEntry[] = rows.map((row) => ({ row, data: row.content, shortLink: null }));

  it("has a list of the files that Excel and this page can read", () => {
    const csv = makeListCsv(entries, ["Table 1.png", "2 SN.png", "طاولة.png"], HEADINGS);
    expect(csv).toBe(
      "\ufeffFile,Name,Content\r\n" +
        "Table 1.png,Table 1,https://example.com/1\r\n" +
        '2 SN.png,,"SN ""7"", blue"\r\n' +
        "طاولة.png,طاولة,https://example.com/%D9%82%D9%84%D9%85\r\n",
    );
    const again = readList(csv, { nameColumn: 1, contentColumn: 2, texts });
    expect(again.hasHeading).toBe(true);
    expect(again.rows.map(({ key }) => key)).toEqual(rows.map(({ key }) => key));
  });

  it("has no cell that a spreadsheet program would calculate", () => {
    const list = readList('=HYPERLINK("https://example.org")\thttps://example.com/1\n@sum\ttel:+966501234567');
    const csv = makeListCsv(
      list.rows.map((row) => ({ row, data: row.content, shortLink: null })),
      ["=1.png", "-2.png"],
      HEADINGS,
    );
    expect(csv.split("\r\n").slice(1, 3)).toEqual([
      `'=1.png,"'=HYPERLINK(""https://example.org"")",https://example.com/1`,
      "'-2.png,'@sum,tel:+966501234567",
    ]);
  });

  it("has the short links of editable codes", () => {
    const [first, second] = entries;
    const csv = makeListCsv(
      [{ ...first, shortLink: "https://qr-anvil.com/r/abc" }, second],
      ["a", "b"],
      HEADINGS,
    );
    expect(csv.split("\r\n").slice(0, 3)).toEqual([
      "\ufeffFile,Name,Content,Short link",
      "a,Table 1,https://example.com/1,https://qr-anvil.com/r/abc",
      'b,,"SN ""7"", blue",',
    ]);
  });

  it("shows the content on the label of a row without a name", () => {
    expect(rows.map(getLabelText)).toEqual(["Table 1", 'SN "7", blue', "طاولة"]);
    const [link] = readList("https://www.example.com/قلم/").rows;
    expect(getLabelText(link)).toBe("example.com/قلم");
  });

  it("repeats each label", () => {
    expect(repeatEntries(entries, 2).map((entry) => entries.indexOf(entry))).toEqual([0, 0, 1, 1, 2, 2]);
  });
});
