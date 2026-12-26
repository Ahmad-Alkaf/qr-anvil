import { describe, expect, it } from "vitest";
import {
  fitText,
  getDirection,
  getLineHeight,
  keepNumberOrder,
  type MeasureText,
} from "@/lib/bulk/name-text";
import {
  DEFAULT_SHEET_ID,
  getCutLines,
  getLabelParts,
  getLabelPlace,
  getPageCount,
  getSheet,
  getSheetForPaper,
  PAPER_SIZES,
  SHEETS,
} from "@/lib/bulk/sheet";

describe("label sheets", () => {
  it("has labels that are on the paper and do not touch each other", () => {
    for (const sheet of SHEETS) {
      const paper = PAPER_SIZES[sheet.paper];
      for (const isRtl of [false, true]) {
        const places = Array.from({ length: sheet.columns * sheet.rows }, (_, index) =>
          getLabelPlace(sheet, index, isRtl),
        );
        for (const [index, { x, y }] of places.entries()) {
          expect(x, sheet.id).toBeGreaterThan(0);
          expect(y, sheet.id).toBeGreaterThan(0);
          expect(x + sheet.width, sheet.id).toBeLessThan(paper.width);
          expect(y + sheet.height, sheet.id).toBeLessThan(paper.height);
          for (const other of places.slice(index + 1)) {
            const isApart =
              Math.abs(other.x - x) >= sheet.width - 1e-9 ||
              Math.abs(other.y - y) >= sheet.height - 1e-9;
            expect(isApart, sheet.id).toBe(true);
          }
        }
      }
    }
  });

  it("puts the code and the name inside the label, not on each other", () => {
    for (const sheet of SHEETS) {
      for (const isRtl of [false, true]) {
        const { code, name } = getLabelParts(sheet, true, isRtl);
        for (const part of [{ ...code, height: code.width }, name!]) {
          expect(part.x, sheet.id).toBeGreaterThanOrEqual(1);
          expect(part.y, sheet.id).toBeGreaterThanOrEqual(1);
          expect(part.x + part.width, sheet.id).toBeLessThanOrEqual(sheet.width - 1);
          expect(part.y + part.height, sheet.id).toBeLessThanOrEqual(sheet.height - 1);
        }
        const isBeside =
          name!.x >= code.x + code.width - 1e-9 ||
          name!.x + name!.width <= code.x + 1e-9 ||
          name!.y >= code.y + code.width - 1e-9;
        expect(isBeside, sheet.id).toBe(true);
        const alone = getLabelParts(sheet, false, isRtl);
        expect(alone.name).toBeNull();
        expect(alone.code.width).toBeGreaterThanOrEqual(code.width);
      }
    }
  });

  it("knows the sizes of the sticker sheets", () => {
    // Left and top edge, and the step to the next column, in mm: the usual
    // measures. A real sheet can be a little different.
    const measures = {
      "a4-stickers-21": [7.25, 15.15, 66],
      "a4-stickers-14": [4.65, 15.15, 101.6],
      "a4-stickers-65": [4.75, 10.7, 40.6],
      "letter-stickers-30": [4.76, 12.7, 69.85],
      "letter-stickers-10": [3.97, 12.7, 106.36],
    };
    for (const [id, [left, top, step]] of Object.entries(measures)) {
      const sheet = getSheet(id);
      expect(sheet.id).toBe(id);
      expect(sheet.left, id).toBeCloseTo(left, 1);
      expect(sheet.top, id).toBeCloseTo(top, 1);
      expect(sheet.width + sheet.gap, id).toBeCloseTo(step, 1);
    }
  });

  it("starts at the right in Arabic", () => {
    const sheet = getSheet("a4-12");
    expect(getLabelPlace(sheet, 0, true)).toEqual(getLabelPlace(sheet, 2, false));
    expect(getLabelPlace(sheet, 3, true)).toEqual(getLabelPlace(sheet, 5, false));
    const { code, name } = getLabelParts(getSheet("a4-stickers-21"), true, true);
    expect(code.x).toBeGreaterThan(name!.x);
    expect(name!.align).toBe("right");
  });

  it("has each number one time, a default, and a similar sheet for the other paper", () => {
    expect(new Set(SHEETS.map(({ id }) => id)).size).toBe(SHEETS.length);
    expect(getSheet("unknown").id).toBe(DEFAULT_SHEET_ID);
    expect(getSheetForPaper(getSheet("a4-24"), "letter").id).toBe("letter-24");
    expect(getSheetForPaper(getSheet("a4-stickers-21"), "letter").id).toBe("letter-stickers-30");
    expect(getSheetForPaper(getSheet("letter-stickers-10"), "a4").id).toBe("a4-stickers-14");
    expect(getSheetForPaper(getSheet("a4-1"), "a4").id).toBe("a4-1");
  });

  it("counts the pages, and draws cut lines only on normal paper", () => {
    expect([0, 1, 12, 13].map((count) => getPageCount(getSheet("a4-12"), count))).toEqual([0, 1, 1, 2]);
    expect(getCutLines(getSheet("a4-12"))).toHaveLength(4 + 5);
    expect(getCutLines(getSheet("a4-1"))).toEqual([]);
    expect(getCutLines(getSheet("a4-stickers-21"))).toEqual([]);
  });
});

/** Each letter is half as wide as the letters are high. */
const measure: MeasureText = (text, fontSize) => Array.from(text).length * fontSize * 0.5;

describe("fitText", () => {
  const box = { width: 40, height: 10, maxFontSize: 5 };

  it("keeps a short name in one line with large letters", () => {
    expect(fitText("Table 1", box, measure)).toEqual({ lines: ["Table 1"], fontSize: 5 });
  });

  it("uses more lines or smaller letters, and keeps all words", () => {
    const text = "Projector of the physics laboratory, second floor";
    const { lines, fontSize } = fitText(text, box, measure);
    expect(lines.join(" ")).toBe(text);
    expect(lines.length * getLineHeight(fontSize)).toBeLessThanOrEqual(box.height + 0.1);
    for (const line of lines) expect(measure(line, fontSize)).toBeLessThanOrEqual(box.width);
  });

  it("breaks a long word, and ends a text that is too long with …", () => {
    const { lines, fontSize } = fitText("x".repeat(400), box, measure);
    expect(lines.at(-1)).toMatch(/x…$/);
    expect(lines.length * getLineHeight(fontSize)).toBeLessThanOrEqual(box.height + 0.1);
    for (const line of lines) expect(measure(line, fontSize)).toBeLessThanOrEqual(box.width);
    const words = fitText("word ".repeat(100).trim(), box, measure);
    expect(words.lines.at(-1)).toMatch(/word…$|wo?r?…$/);
  });

  it("does not break an emoji or a letter with a mark", () => {
    const { lines } = fitText("👨‍👩‍👧‍👦".repeat(30), { ...box, height: 3 }, (text, size) => text.length * size * 0.1);
    expect(lines.join("").replace("…", "").split("👨‍👩‍👧‍👦").every((part) => part === "")).toBe(true);
  });
});

describe("keepNumberOrder", () => {
  const show = (text: string) => keepNumberOrder(text).replaceAll("\u202d", "[").replaceAll("\u202c", "]");

  it("keeps the parts of a phone number in their sequence", () => {
    expect(show("مكتب 050 123 4567، يسار")).toBe("مكتب [050 123 4567]، يسار");
    expect(show("سارة +966 50 123 4567")).toBe("سارة [+966 50 123 4567]");
    expect(show("مكتب ٠٥٠ ١٢٣ ٤٥٦٧")).toBe("مكتب [٠٥٠ ١٢٣ ٤٥٦٧]");
    expect(show("مكتب 050-123-4567")).toBe("مكتب [050-123-4567]");
  });

  it("does not change other names", () => {
    for (const name of ["طاولة 12", "من 5 - 10", "من 5-10", "Table 7", "غرفة 1، دور 2", "مبنى 2 101", "طابق 1 12 غرفة", "قاعة ٢ ١٠١", "مبنى 2 101 5", "مبنى 1234، غرفة 567"]) {
      expect(show(name)).toBe(name);
    }
  });
});

describe("getDirection", () => {
  it("uses the first letter", () => {
    expect(getDirection("طاولة 1")).toBe("rtl");
    expect(getDirection("1 طاولة")).toBe("rtl");
    expect(getDirection("Table طاولة")).toBe("ltr");
    expect(getDirection("123")).toBe("ltr");
  });
});
