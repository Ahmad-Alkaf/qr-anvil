import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CodeEntry } from "@/lib/bulk/labels";
import { readList } from "@/lib/bulk/list";
import { getSheet } from "@/lib/bulk/sheet";
import { makeSheetPdf, type SheetOptions } from "@/lib/bulk/sheet-pdf";
import { decodeQRImage } from "./helpers/decode-qr";
import { svgDomGlobals } from "./helpers/svg-dom";

beforeEach(() => {
  for (const [name, value] of Object.entries(svgDomGlobals)) vi.stubGlobal(name, value);
});
afterEach(() => vi.unstubAllGlobals());

const entries: CodeEntry[] = readList(
  Array.from({ length: 14 }, (_, index) => `Table ${index}\thttps://example.com/${index}`).join("\n"),
).rows.map((row) => ({ row, data: row.content, shortLink: null }));

async function make(options: Partial<SheetOptions> = {}) {
  // The names need the canvas of a browser.
  const all = { sheet: getSheet("a4-12"), hasNames: false, copies: 1, isRtl: false, title: "Labels", ...options };
  const progress: number[] = [];
  const blob = await makeSheetPdf(entries, { color: "#000000", logo: null }, all, (done) => progress.push(done));
  return { pdf: await PDFDocument.load(await blob.arrayBuffer()), progress };
}

const read = (stream: PDFRawStream) =>
  Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1");

/** The text and the place in mm (from the left and the top) of each code. */
async function readPage(page: PDFPage) {
  const contents = page.node.Contents() as PDFArray;
  const source = contents.asArray().map((ref) => read(page.doc.context.lookup(ref) as PDFRawStream)).join("\n");
  const objects = page.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
  const draws = source.matchAll(/([\d.-]+) 0 0 ([\d.-]+) ([\d.-]+) ([\d.-]+) cm\s+\/(\S+) Do/g);
  return Promise.all(
    [...draws].map(async ([, , scale, x, y, name]) => {
      const form = objects.lookup(PDFName.of(name)) as PDFRawStream;
      const { width: side } = form.dict.lookup(PDFName.of("BBox"), PDFArray).asRectangle();
      const bars = [...read(form).matchAll(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re/g)]
        .map(([, left, bottom, width, height]) => `M${left} ${side - Number(bottom) - Number(height)}h${width}v${height}h-${width}z`)
        .join("");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side * 20}" height="${side * 20}" viewBox="0 0 ${side} ${side}"><path d="${bars}"/></svg>`;
      const size = side * Number(scale);
      const toMm = (points: number) => (points * 25.4) / 72;
      return {
        text: await decodeQRImage(Buffer.from(svg)),
        x: toMm(Number(x)),
        y: toMm(page.getHeight() - Number(y) - size),
        width: toMm(size),
      };
    }),
  );
}

describe("makeSheetPdf", () => {
  it("puts each code in its place on pages of the exact size", async () => {
    const { pdf, progress } = await make();
    const pages = pdf.getPages();
    expect(pages.map((page) => page.getSize())).toEqual(
      Array(2).fill({ width: expect.closeTo(595.28, 1), height: expect.closeTo(841.89, 1) }),
    );
    const codes = (await Promise.all(pages.map(readPage))).flat();
    expect(codes.map(({ text }) => text)).toEqual(entries.map(({ data }) => data));
    // The label is 63.3 x 69.3 mm, and the code is in its center.
    expect(codes[0].x + codes[0].width / 2).toBeCloseTo(10 + 190 / 6, 1);
    expect(codes[4].y + codes[4].width / 2).toBeCloseTo(10 + (277 / 4) * 1.5, 1);
    expect(codes[12].x).toBeCloseTo(codes[0].x, 3);
    expect(progress.at(-1)).toBe(14);
    expect(pdf.getTitle()).toBe("Labels");
  });

  it("does not wait for a timer when another tab is in front", async () => {
    const setTimeout = vi.spyOn(globalThis, "setTimeout");
    await make({ copies: 20 });
    expect(setTimeout).toHaveBeenCalled();
    setTimeout.mockClear();
    vi.stubGlobal("document", { ...document, visibilityState: "hidden" });
    const { pdf } = await make({ copies: 20 });
    expect(setTimeout).not.toHaveBeenCalled();
    expect(pdf.getPageCount()).toBe(24);
    setTimeout.mockRestore();
  });

  it("tells the print program not to change the size", async () => {
    const { pdf } = await make();
    expect(pdf.catalog.getViewerPreferences()?.getPrintScaling()).toBe("None");
  });

  it("starts at the right in Arabic, and repeats each label", async () => {
    const { pdf } = await make({ isRtl: true, copies: 2 });
    expect(pdf.getPageCount()).toBe(3);
    const codes = await readPage(pdf.getPage(0));
    expect(codes.slice(0, 4).map(({ text }) => text)).toEqual(
      [0, 0, 1, 1].map((index) => entries[index].data),
    );
    expect(codes[0].x).toBeGreaterThan(codes[1].x);
    expect(codes[1].x).toBeGreaterThan(codes[2].x);
  });
});
