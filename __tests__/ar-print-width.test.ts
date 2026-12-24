import QRCodeStyling from "qr-code-styling";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PrintWidth } from "@/components/ar/generator/print-width";
import { getPrintWidth } from "@/lib/ar/print-width";
import type { ErrorCorrection } from "@/lib/qr-export";
import { toQRByteString } from "@/lib/qr-styling-options";
import { svgDomGlobals } from "./helpers/svg-dom";

beforeEach(() => {
  for (const [name, value] of Object.entries(svgDomGlobals)) vi.stubGlobal(name, value);
});
afterEach(() => vi.unstubAllGlobals());

/** The squares on one side of the real code. */
function countSquares(content: string, level: ErrorCorrection): number {
  const code = new QRCodeStyling({
    type: "svg",
    data: toQRByteString(content),
    qrOptions: { errorCorrectionLevel: level },
  });
  return code._qr!.getModuleCount();
}
const MIN_SQUARE_CM = 0.0396;

describe("getPrintWidth", () => {
  it.each(["L", "M", "Q", "H"] as const)("is correct at each limit of level %s", (level) => {
    const widths = new Set<number>();
    for (let length = 1; length <= 2953; length++) {
      const width = getPrintWidth("a".repeat(length), level);
      if (width === null) {
        expect(() => countSquares("a".repeat(length), level)).toThrow();
        break;
      }
      // The last length of each width, and the first one of the next.
      const next = getPrintWidth("a".repeat(length + 1), level);
      if (width === next && widths.has(width)) continue;
      widths.add(width);
      const squares = countSquares("a".repeat(length), level);
      expect(width).toBe(Math.max(2, Math.ceil(squares * MIN_SQUARE_CM)));
    }
    expect([...widths]).toEqual([2, 3, 4, 5, 6, 7, 8]);
  });

  it.each([
    [0, "M", 2],
    [20, "M", 2],
    [40, "M", 3],
    [120, "M", 4],
    [200, "M", 5],
    [40, "H", 4],
  ] as const)("a WhatsApp message of %i letters at level %s: %i cm", (count, level, width) => {
    const message = "السلام عليكم، أريد أن أطلب قهوة ".repeat(10).slice(0, count);
    const text = message && `?text=${encodeURIComponent(message)}`;
    const content = `https://wa.me/966501234567${text}`;
    expect(getPrintWidth(content, level)).toBe(width);
    expect(Math.ceil(countSquares(content, level) * MIN_SQUARE_CM)).toBeLessThanOrEqual(width);
  });

  it("counts the bytes of Arabic letters", () => {
    expect(getPrintWidth("م".repeat(76), "M")).toBe(2);
    expect(getPrintWidth("م".repeat(77), "M")).toBe(3);
  });
});

describe("the line about the print width", () => {
  const read = (length: number, onMakeEditable?: () => void) =>
    renderToStaticMarkup(
      createElement(PrintWidth, { content: "a".repeat(length), level: "M", onMakeEditable }),
    )
      .replace(/<[^>]+>/g, "")
      .replace("\u00a0", " ");
  const makeEditable = () => {};

  it("offers an editable code only for a content that can have one", () => {
    expect(read(152, makeEditable)).toBe("");
    expect(read(153, makeEditable)).toBe(
      "للطباعة: اجعل عرض الباركود 3 سم أو أكثر لأن محتواه طويل، أو حوّله إلى باركود قابل للتعديل فيبقى صغيرًا مهما طال المحتوى.",
    );
    expect(read(153)).toBe("للطباعة: اجعل عرض الباركود 3 سم أو أكثر لأن محتواه طويل.");
  });

  it("offers the editable code also when a normal one is not possible", () => {
    expect(read(2332, makeEditable)).toBe(
      "لا يتسع الباركود العادي لهذا المحتوى. حوّله إلى باركود قابل للتعديل فيفتحه كاملًا ويبقى صغيرًا.",
    );
    expect(read(2332)).toBe("");
  });
});
