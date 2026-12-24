import sharp, { type Sharp } from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CORNER_DOT_TYPES,
  CORNER_SQUARE_TYPES,
  DOT_TYPES,
  type QRCornerDotType,
  type QRCornerSquareType,
  type QRDotType,
} from "@/lib/qr";
import { renderQRBlob, type RenderOptions } from "@/lib/qr-export";
import { createPdf } from "@/lib/qr-pdf";
import { decodeQRImage } from "./helpers/decode-qr";
import { pdfToSvg } from "./helpers/pdf-to-svg";
import { svgDomGlobals } from "./helpers/svg-dom";

// A canvas makes the copy of the logo, and Node.js has no canvas.
vi.mock("@/lib/logo-image", () => ({ prepareLogoForPdf: async (logo: string) => logo }));

const DATA = "https://example.com/menu";
const CODE: Omit<RenderOptions, "format"> = {
  data: DATA,
  fgColor: "#000000",
  bgColor: "#FFFFFF",
  errorCorrection: "H",
  dotType: "square",
  cornerSquareType: "square",
  cornerDotType: "square",
};
/** The white border of the PDF page. */
const PADDING = 40;

async function renderFiles(options: Partial<RenderOptions> = {}) {
  const read = async (blob: Blob) => Buffer.from(await blob.arrayBuffer());
  const code = { ...CODE, ...options };
  const svg = await read(await renderQRBlob({ ...code, format: "svg" }));
  const pdf = await read(await renderQRBlob({ ...code, format: "pdf" }));
  return { svg, pdf, page: await pdfToSvg(pdf) };
}

/** The part of the pixels that are not almost the same in the two files. */
async function getDifference(svg: Buffer, pageSvg: string) {
  const draw = (image: Sharp) => image.flatten({ background: "#fff" }).removeAlpha().raw();
  const expected = await draw(sharp(svg)).toBuffer();
  const page = sharp(Buffer.from(pageSvg));
  const actual = await draw(
    page.extract({ left: PADDING, top: PADDING, width: 600, height: 600 }),
  ).toBuffer();
  expect(actual.length).toBe(expected.length);
  let count = 0;
  for (let index = 0; index < actual.length; index++) {
    if (Math.abs(actual[index] - expected[index]) > 48) count++;
  }
  return count / actual.length;
}

beforeEach(() => {
  for (const [name, value] of Object.entries(svgDomGlobals)) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the vector PDF", () => {
  const styles: [QRDotType, QRCornerSquareType, QRCornerDotType][] = [
    ...DOT_TYPES.map((type) => [type, "square", "square"] as const),
    ...CORNER_SQUARE_TYPES.map((type) => ["square", type, "square"] as const),
    ...CORNER_DOT_TYPES.map((type) => ["square", "square", type] as const),
  ].map((style) => [...style]);

  it.each(styles)("shows the same code as the SVG: %s, %s, %s", async (...style) => {
    const [dotType, cornerSquareType, cornerDotType] = style;
    const { svg, page } = await renderFiles({ dotType, cornerSquareType, cornerDotType });
    expect(await getDifference(svg, page.svg)).toBeLessThan(0.0005);
    // The strict reader of the tests knows only square corners.
    if (cornerSquareType === "square") {
      expect(await decodeQRImage(Buffer.from(page.svg))).toBe(DATA);
    }
    expect(page.pictures).toEqual([]);
    // One path for each color area, so no thin lines between the dots.
    expect(page.fills).toBe(8);
  });

  it("keeps the colors, and leaves out a transparent background", async () => {
    const colors = { fgColor: "#1e3a8a", bgColor: "#fde68a" };
    const { svg, page } = await renderFiles(colors);
    expect(await getDifference(svg, page.svg)).toBeLessThan(0.0005);
    const { page: clear } = await renderFiles({ bgColor: "transparent" });
    expect(clear.fills).toBe(7);
    expect(await decodeQRImage(Buffer.from(clear.svg))).toBe(DATA);
  });

  const makeLogo = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 60, alpha: 0.5 } } })
      .composite([
        // The top left corner has another color, so a turned picture is found.
        {
          input: { create: { width: width / 2, height: height / 2, channels: 3, background: "#0a5" } },
          top: 0,
          left: 0,
        },
      ]);

  it.each([
    ["PNG", 900, 900, "transparent"],
    ["PNG", 1200, 500, "#ffffff"],
    ["JPEG", 700, 1000, "#ffffff"],
  ] as const)(
    "puts a %s logo of %i x %i in the same place, with all of its pixels",
    async (type, width, height, bgColor) => {
      const picture = makeLogo(width, height);
      const file = await (type === "PNG" ? picture.png() : picture.flatten().jpeg()).toBuffer();
      const logoImage = `data:image/${type.toLowerCase()};base64,${file.toString("base64")}`;
      for (const logoOverscan of [0, 0.2]) {
        const design = { bgColor, logoImage, logoOverscan, logoSize: 0.5, logoMargin: 0.02 };
        const { svg, page } = await renderFiles(design);
        expect(await getDifference(svg, page.svg)).toBeLessThan(0.002);
        expect(await decodeQRImage(Buffer.from(page.svg))).toBe(DATA);
        expect(page.pictures).toMatchObject([{ width, height }]);
      }
    },
  );

  it("holds the longest content", async () => {
    const data = "a".repeat(2953);
    const { pdf, page } = await renderFiles({ data, errorCorrection: "L" });
    expect(await decodeQRImage(Buffer.from(page.svg))).toBe(data);
    expect(pdf.length).toBeLessThan(400_000);
  });
});

describe("the PDF when the shapes fail", () => {
  it("holds the picture, and does not hide the error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const picture = await sharp({
      create: { width: 600, height: 600, channels: 3, background: "#0a5" },
    })
      .png()
      .toBuffer();
    const brokenSvg = { querySelector: () => null } as unknown as SVGSVGElement;
    const pdf = await createPdf(brokenSvg, null, async () => new Blob([new Uint8Array(picture)]));
    const page = await pdfToSvg(Buffer.from(await pdf.arrayBuffer()));
    expect(page.pictures).toMatchObject([{ width: 600, height: 600 }]);
    expect(page.fills).toBe(0);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
