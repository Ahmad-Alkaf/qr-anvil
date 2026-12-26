import { createPacer } from "./pace";
import { getCodeDrawing, drawCode, getPngSide, toSvg, type CodeDesign } from "./draw-code";
import type { CodeLevel } from "./code-size";
import { loadMatrixMaker } from "./code-matrix";
import { getFileNames } from "./file-names";
import type { CodeEntry } from "./labels";
import { createZip, type ZipEntry } from "./zip";

export type PictureFormat = "png" | "svg";
/** Gets the number of codes that are ready. */
export type OnProgress = (done: number) => void;

/** A logo covers a part of the code. */
export function getLevel(design: CodeDesign): CodeLevel {
  return design.logo ? "H" : "M";
}

/** An SVG has no real size. This one opens in a usual width. */
const SVG_WIDTH = 1000;

/** The headings of `list.csv`. */
export interface ListHeadings {
  file: string;
  name: string;
  content: string;
  shortLink: string;
}

/** The ZIP file: one picture for each code, and a list of the files. */
export async function makeZip(
  entries: readonly CodeEntry[],
  design: CodeDesign,
  format: PictureFormat,
  headings: ListHeadings,
  onProgress: OnProgress,
): Promise<Blob> {
  const makeMatrix = await loadMatrixMaker();
  const logoImage = design.logo && (await loadPicture(design.logo.image));
  const names = getFileNames(entries.map(({ row }) => row)).map((name) => `${name}.${format}`);
  const canvas = document.createElement("canvas");
  const pace = createPacer();
  const files: ZipEntry[] = [];
  for (const [index, { data }] of entries.entries()) {
    const drawing = getCodeDrawing(makeMatrix(data, getLevel(design)), design.logo);
    const picture =
      format === "svg"
        ? new TextEncoder().encode(toSvg(drawing, design, SVG_WIDTH))
        : await drawPng(canvas, drawing, design.color, logoImage);
    files.push({ name: names[index], data: picture });
    onProgress(index + 1);
    await pace();
  }
  files.push({
    name: "list.csv",
    data: new TextEncoder().encode(makeListCsv(entries, names, headings)),
  });
  return new Blob(createZip(files, new Date()), { type: "application/zip" });
}

async function drawPng(
  canvas: HTMLCanvasElement,
  drawing: ReturnType<typeof getCodeDrawing>,
  color: string,
  logoImage: HTMLImageElement | null,
): Promise<Uint8Array<ArrayBuffer>> {
  const width = getPngSide(drawing.side);
  canvas.width = width;
  canvas.height = width;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser gives no canvas.");
  drawCode(context, drawing, color, logoImage, { x: 0, y: 0, width });
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("The browser made no PNG.");
  return new Uint8Array(await blob.arrayBuffer());
}

export function loadPicture(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The logo does not open."));
    image.src = url;
  });
}

/** Excel opens a CSV file as UTF-8 only with this mark. */
const BYTE_ORDER_MARK = "\ufeff";

/** What is in each file. The short link has a column only when there is one. */
export function makeListCsv(
  entries: readonly CodeEntry[],
  fileNames: readonly string[],
  headings: ListHeadings,
): string {
  const hasShortLinks = entries.some(({ shortLink }) => shortLink);
  const rows = [
    [headings.file, headings.name, headings.content, headings.shortLink],
    ...entries.map(({ row, shortLink }, index) => [
      fileNames[index],
      row.name,
      row.content,
      shortLink ?? "",
    ]),
  ];
  const lines = rows.map((cells) =>
    cells.slice(0, hasShortLinks ? 4 : 3).map(quoteCell).join(","),
  );
  return `${BYTE_ORDER_MARK}${lines.join("\r\n")}\r\n`;
}

function quoteCell(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}
