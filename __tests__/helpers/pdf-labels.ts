import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  type PDFPage,
} from "pdf-lib";
import { readDrawnTexts, type DrawnText } from "./canvas";
import { decodeQRImage } from "./decode-qr";

const read = (stream: PDFRawStream) => Buffer.from(decodePDFRawStream(stream).decode());

interface Box {
  /** The place in mm, from the left and the top of the page. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageCode extends Box {
  /** The content of the code. */
  text: string;
}

export interface PageName extends Box {
  lines: DrawnText[];
}

/** Each code and each name on a page of a label sheet. The names are the ones
 * of `FakeCanvas`. */
export async function readLabels(page: PDFPage) {
  const contents = page.node.Contents() as PDFArray;
  const source = contents
    .asArray()
    .map((ref) => read(page.doc.context.lookup(ref) as PDFRawStream).toString("latin1"))
    .join("\n");
  const objects = page.node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
  const codes: PageCode[] = [];
  const names: PageName[] = [];
  const toMm = (points: number) => (points * 25.4) / 72;
  for (const [, scaleX, scaleY, left, bottom, name] of source.matchAll(
    /([\d.-]+) 0 0 ([\d.-]+) ([\d.-]+) ([\d.-]+) cm\s+\/(\S+) Do/g,
  )) {
    const object = objects.lookup(PDFName.of(name)) as PDFRawStream;
    const getBox = (width: number, height: number): Box => ({
      x: toMm(Number(left)),
      y: toMm(page.getHeight() - Number(bottom) - height),
      width: toMm(width),
      height: toMm(height),
    });
    if (object.dict.lookup(PDFName.of("Subtype")) === PDFName.of("Image")) {
      const width = object.dict.lookup(PDFName.of("Width"), PDFNumber).asNumber();
      const lines = readDrawnTexts(read(object), width);
      names.push({ lines, ...getBox(Number(scaleX), Number(scaleY)) });
      continue;
    }
    const { width: side } = object.dict.lookup(PDFName.of("BBox"), PDFArray).asRectangle();
    const bars = [...read(object).toString("latin1").matchAll(/([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re/g)]
      .map(([, x, y, width, height]) => `M${x} ${side - Number(y) - Number(height)}h${width}v${height}h-${width}z`)
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side * 20}" height="${side * 20}" viewBox="0 0 ${side} ${side}"><path d="${bars}"/></svg>`;
    codes.push({
      text: await decodeQRImage(Buffer.from(svg)),
      ...getBox(side * Number(scaleX), side * Number(scaleY)),
    });
  }
  return { codes, names };
}
