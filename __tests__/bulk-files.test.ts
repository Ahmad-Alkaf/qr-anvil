import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeZip, type ListHeadings, type PictureFormat } from "@/lib/bulk/code-files";
import { checkEntries, getEditableState } from "@/lib/bulk/editable-codes";
import type { CodeEntry } from "@/lib/bulk/labels";
import { readList } from "@/lib/bulk/list";
import { getLabelPlace, getSheet } from "@/lib/bulk/sheet";
import { makeSheetPdf, type SheetOptions } from "@/lib/bulk/sheet-pdf";
import { FakeCanvas } from "./helpers/canvas";
import { decodeQRImage } from "./helpers/decode-qr";
import { readLabels } from "./helpers/pdf-labels";
import { svgDomGlobals } from "./helpers/svg-dom";
import { readZip } from "./helpers/zip";

const page = { visibilityState: "visible" };

beforeEach(() => {
  page.visibilityState = "visible";
  for (const [name, value] of Object.entries(svgDomGlobals)) vi.stubGlobal(name, value);
  const createElement = (tagName: string) =>
    tagName === "canvas" ? new FakeCanvas() : svgDomGlobals.document.createElement(tagName);
  vi.stubGlobal("document", Object.assign(page, { ...svgDomGlobals.document, createElement, body: {} }));
  vi.stubGlobal("getComputedStyle", () => ({ fontFamily: "Test" }));
  vi.stubGlobal("Image", svgDomGlobals.window.Image);
});
afterEach(() => vi.unstubAllGlobals());

const HEADINGS: ListHeadings = { file: "File", name: "Name", content: "Content", shortLink: "Short link" };
const DESIGN = { color: "#1d4ed8", logo: null };

/** Names that look like each other, with and without a Tracked code, texts,
 * and rows without a name. */
const { rows, wrongRows } = readList(
  [
    "Table 1\thttps://example.com/menu?table=1",
    "Table 2\thttps://example.com/menu?table=2",
    "table 2\thttps://example.com/menu?table=22",
    "طاولة رقم 4\thttps://example.com/قائمة?table=4",
    "Lobby\tWIFI:T:WPA;S:Guest;P:secret123;;",
    "\thttps://example.com/no-name",
    'Café "Ali"\thttps://example.com/6?a=1,2',
    "Table 8\thttps://example.com/menu?table=8",
    "=1+2\ttel:+966501234567",
    "Table 10\thttps://example.com/menu?table=10",
  ].join("\n"),
);

/** Rows 2, 4, and 8 have a Tracked code. The user did not make the others. */
const shortLinks = new Map([1, 3, 7].map((index) => [rows[index].key, `https://qr-anvil.com/r/code${index}`]));
const mixed: CodeEntry[] = rows.map((row) => {
  const shortLink = shortLinks.get(row.key) ?? null;
  return { row, data: shortLink ?? row.content, shortLink };
});

function readCsv(text: string) {
  return text
    .replace(/^\ufeff/, "")
    .trimEnd()
    .split("\r\n")
    .map((line) =>
      [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)].map(([, quoted, plain]) =>
        quoted === undefined ? plain : quoted.replaceAll('""', '"'),
      ),
    );
}

/** What a person finds in the ZIP file: the code in each picture, by its name. */
async function openZip(entries: readonly CodeEntry[], format: PictureFormat, design: Parameters<typeof makeZip>[1] = DESIGN) {
  const progress: number[] = [];
  const blob = await makeZip(entries, design, format, HEADINGS, (done) => progress.push(done));
  expect(progress).toEqual(entries.map((_, index) => index + 1));
  const files = readZip(Buffer.from(await blob.arrayBuffer()));
  const list = readCsv(files.at(-1)!.data.toString("utf8"));
  const pictures = await Promise.all(
    files.slice(0, -1).map(async ({ name, data }) => ({
      name,
      data,
      ...(await sharp(data).metadata()),
      text: await decodeQRImage(data),
    })),
  );
  return { files, pictures, list };
}

describe("the ZIP file", () => {
  it("has a list without a wrong row in this test", () => {
    expect(wrongRows).toEqual([]);
    expect(rows).toHaveLength(10);
  });

  it.each(["png", "svg"] as const)("gives each %s file the name of the code in it", async (format) => {
    const { files, pictures, list } = await openZip(mixed, format);
    expect(files.at(-1)?.name).toBe("list.csv");
    // The file name, without the changes for the file system.
    const names = [
      "Table 1", "Table 2", "table 2 (2)", "طاولة رقم 4", "Lobby", "6 example.com-no-name",
      "Café -Ali", "Table 8", "=1+2", "Table 10",
    ];
    expect(pictures.map(({ name, text }) => `${name} => ${text}`)).toEqual(
      mixed.map(({ data }, index) => `${names[index]}.${format} => ${data}`),
    );
    expect(pictures.map((picture) => picture.format)).toEqual(mixed.map(() => format));
    // A cut picture can still be read, so the size is a part of the test.
    for (const { width, height } of pictures) {
      expect(width).toBe(height);
      expect(width).toBeGreaterThanOrEqual(1000);
    }
    expect(list[0]).toEqual(["File", "Name", "Content", "Short link"]);
    expect(list.slice(1)).toEqual(
      mixed.map(({ row, shortLink }, index) => [
        `${pictures[index].name}`.replace(/^=/, "'="),
        row.name.replace(/^=/, "'="),
        row.content,
        shortLink ?? "",
      ]),
    );
  });

  it("has the full picture, with the white border on each side", async () => {
    const { pictures } = await openZip(mixed.slice(0, 2), "png");
    for (const { data, width } of pictures) {
      const { info } = await sharp(data).trim().toBuffer({ resolveWithObject: true });
      expect(info.width).toBe(info.height);
      expect(-info.trimOffsetLeft!).toBe(-info.trimOffsetTop!);
      expect(info.width - 2 * info.trimOffsetLeft!).toBe(width);
    }
  });

  it("is the same when another tab is in front, and does not wait for the browser", async () => {
    const { pictures } = await openZip(mixed.slice(0, 3), "png");
    page.visibilityState = "hidden";
    const toBlob = vi.spyOn(FakeCanvas.prototype, "toBlob");
    const hidden = await openZip(mixed.slice(0, 3), "png");
    expect(hidden.pictures.map(({ name, data }) => [name, data])).toEqual(
      pictures.map(({ name, data }) => [name, data]),
    );
    expect(toBlob).not.toHaveBeenCalled();
    toBlob.mockRestore();
  });

  it("can be read with a logo", async () => {
    const image = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#c45b28" } }).png().toBuffer();
    const logo = { image: `data:image/png;base64,${image.toString("base64")}`, width: 60, height: 40 };
    const { pictures } = await openZip(mixed.slice(0, 5), "png", { color: "#000000", logo });
    expect(pictures.map(({ text }) => text)).toEqual(mixed.slice(0, 5).map(({ data }) => data));
  });

  it("stops when the user stops it", async () => {
    const controller = new AbortController();
    let count = 0;
    const zip = makeZip(mixed, DESIGN, "svg", HEADINGS, () => {
      if (++count === 3) controller.abort("canceled");
    }, controller.signal);
    await expect(zip).rejects.toBe("canceled");
    expect(count).toBe(3);
  });
});

describe("the label sheet", () => {
  const LABEL_TEXTS = [
    "Table 1", "Table 2", "table 2", "طاولة رقم 4", "Lobby", "example.com/no-name",
    'Café "Ali"', "Table 8", "=1+2", "Table 10",
  ];

  async function openSheet(entries: readonly CodeEntry[], options: Partial<SheetOptions> = {}) {
    const all = { sheet: getSheet("a4-4"), hasNames: true, copies: 1, isRtl: false, title: "Labels", ...options };
    const blob = await makeSheetPdf(entries, DESIGN, all, () => {});
    const pdf = await PDFDocument.load(await blob.arrayBuffer());
    const perPage = all.sheet.columns * all.sheet.rows;
    const pages = await Promise.all(pdf.getPages().map(readLabels));
    /** The label that has this box, by its place on the page. */
    const getIndex = (box: { x: number; y: number; width: number; height: number }) =>
      Array.from({ length: perPage }, (_, index) => index).find((index) => {
        const place = getLabelPlace(all.sheet, index, all.isRtl);
        return (
          box.x >= place.x - 0.01 && box.x + box.width <= place.x + all.sheet.width + 0.01 &&
          box.y >= place.y - 0.01 && box.y + box.height <= place.y + all.sheet.height + 0.01
        );
      });
    return pages.flatMap(({ codes, names }) => {
      if (all.hasNames) expect(names).toHaveLength(codes.length);
      const nameOf = new Map(names.map((name) => [getIndex(name), name.lines]));
      return codes.map((code) => ({ code: code.text, lines: nameOf.get(getIndex(code)) ?? [] }));
    });
  }

  it("has the name of each code on its own label", async () => {
    const labels = await openSheet(mixed);
    expect(labels.map(({ code, lines }) => [lines.map(({ text }) => text).join(" "), code])).toEqual(
      mixed.map(({ data }, index) => [LABEL_TEXTS[index], data]),
    );
  });

  it("writes each name in the direction of its letters", async () => {
    const labels = await openSheet(mixed, { isRtl: true });
    expect(labels.map(({ lines }) => lines[0].direction)).toEqual(
      LABEL_TEXTS.map((text) => (text.startsWith("ط") ? "rtl" : "ltr")),
    );
    expect(labels.map(({ code }) => code)).toEqual(mixed.map(({ data }) => data));
  });

  it("keeps the parts of a phone number in their sequence", async () => {
    // The number is on two lines.
    const { rows } = readList("مكتب 050 123 4567\thttps://example.com/1");
    const [{ lines }] = await openSheet(rows.map((row) => ({ row, data: row.content, shortLink: null })));
    expect(lines.map(({ text }) => text).join(" ")).toBe("مكتب \u202d050 123\u202c 4567");
  });

  it("repeats a code with its name, also on small labels", async () => {
    const labels = await openSheet(mixed.slice(0, 3), { sheet: getSheet("a4-stickers-21"), copies: 2 });
    expect(labels.map(({ code, lines }) => `${lines.map(({ text }) => text).join(" ")} ${code}`)).toEqual(
      [0, 0, 1, 1, 2, 2].map((index) => `${LABEL_TEXTS[index]} ${mixed[index].data}`),
    );
  });

  it("has no names when the user does not want them", async () => {
    const labels = await openSheet(mixed, { hasNames: false });
    expect(labels).toEqual(mixed.map(({ data }) => ({ code: data, lines: [] })));
  });
});

describe("Tracked codes in the files", () => {
  it("keep their rows when some codes are made and others are normal", () => {
    const state = getEditableState(rows, { shortLinks, links: new Map() });
    expect(state.entries.map(({ row, data }) => [row.name, data])).toEqual([
      ["Table 2", "https://qr-anvil.com/r/code1"],
      ["طاولة رقم 4", "https://qr-anvil.com/r/code3"],
      ["Lobby", "WIFI:T:WPA;S:Guest;P:secret123;;"],
      ["Table 8", "https://qr-anvil.com/r/code7"],
      ["=1+2", "tel:+966501234567"],
    ]);
  });

  it("do not go into a file after the user deleted them", () => {
    const { entries } = getEditableState(rows, { shortLinks, links: new Map() });
    const now = new Map(shortLinks);
    now.delete(rows[3].key);
    now.set(rows[7].key, "https://qr-anvil.com/r/other");
    const checked = checkEntries(entries, now);
    expect(checked.lost).toEqual([rows[3]]);
    expect(checked.entries.map(({ row, data, shortLink }) => [row.name, data, shortLink])).toEqual([
      ["Table 2", "https://qr-anvil.com/r/code1", "https://qr-anvil.com/r/code1"],
      ["Lobby", "WIFI:T:WPA;S:Guest;P:secret123;;", null],
      ["Table 8", "https://qr-anvil.com/r/other", "https://qr-anvil.com/r/other"],
      ["=1+2", "tel:+966501234567", null],
    ]);
    expect(checkEntries(entries, shortLinks)).toEqual({ entries, lost: [] });
  });
});
