import { createPacer } from "./pace";
import { getCodeDrawing, drawCode, getPngSide, toSvg, type CodeDesign } from "./draw-code";
import type { CodeLevel } from "./code-size";
import { loadMatrixMaker } from "./code-matrix";
import { getFileNames } from "./file-names";
import type { CodeEntry } from "./labels";
import { createZip } from "./zip";

export type PictureFormat = "png" | "svg";
/** Gets the number of codes that are ready. */
export type OnProgress = (done: number) => void;

/** Why the page made no file. */
export type FileStop =
  | { cause: "failed" | "canceled" }
  /** A part of the page did not load. */
  | { cause: "offline" }
  /** The user changed the list or a setting, so the file would be old. */
  | { cause: "changed" }
  /** The server did not tell which Tracked codes the account has. */
  | { cause: "not-checked" }
  /** The rows whose Tracked code is not in the account any more. */
  | { cause: "lost"; rows: string[] };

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
  signal?: AbortSignal,
): Promise<Blob> {
  const makeMatrix = await loadMatrixMaker();
  const logoImage = design.logo && (await loadPicture(design.logo.image));
  const names = getFileNames(entries.map(({ row }) => row)).map((name) => `${name}.${format}`);
  const canvas = document.createElement("canvas");
  const pace = createPacer(signal);
  const zip = createZip(new Date());
  for (const [index, { data }] of entries.entries()) {
    const drawing = getCodeDrawing(makeMatrix(data, getLevel(design)), design.logo);
    const picture =
      format === "svg"
        ? new TextEncoder().encode(toSvg(drawing, design, SVG_WIDTH))
        : await drawPng(canvas, drawing, design.color, logoImage);
    zip.add(names[index], picture);
    onProgress(index + 1);
    await pace();
  }
  zip.add("list.csv", new TextEncoder().encode(makeListCsv(entries, names, headings)));
  return new Blob(zip.finish(), { type: "application/zip" });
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
  return getPngBytes(canvas);
}

async function getPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array<ArrayBuffer>> {
  // In a hidden tab, `toBlob` waits for more than one second. This function
  // does not wait, but it takes a little more time.
  if (document.visibilityState === "hidden") {
    const [, base64] = canvas.toDataURL("image/png").split(",");
    return Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  }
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
    cells
      .slice(0, hasShortLinks ? 4 : 3)
      .map((cell) => quoteCell(protectCell(cell)))
      .join(","),
  );
  return `${BYTE_ORDER_MARK}${lines.join("\r\n")}\r\n`;
}

/** A spreadsheet calculates a cell that starts with one of these marks. With
 * "'" in front, it shows the text of the cell. */
function protectCell(cell: string): string {
  return /^[=+\-@]/.test(cell) ? `'${cell}` : cell;
}

function quoteCell(cell: string): string {
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}
