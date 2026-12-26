/** The label sheets as a PDF. Import this file with `import()`: pdf-lib is
 * large, and only this download needs it. */
import {
  concatTransformationMatrix,
  drawObject,
  fill,
  grayscale,
  lineTo,
  moveTo,
  PDFDocument,
  popGraphicsState,
  PrintScaling,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingColor,
  setLineWidth,
  setStrokingColor,
  stroke,
  type PDFImage,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";
import { loadMatrixMaker } from "./code-matrix";
import { getLevel, type OnProgress } from "./code-files";
import { getCodeDrawing, type CodeDesign, type CodeDrawing } from "./draw-code";
import { loadNameFont, makeNamePicture, type NamePicture } from "./draw-name";
import { getLabelText, repeatEntries, type CodeEntry } from "./labels";
import { createPacer } from "./pace";
import { getCutLines, getLabelParts, getLabelPlace, PAPER_SIZES, type Sheet } from "./sheet";

const POINTS_PER_MM = 72 / 25.4;

export interface SheetOptions {
  sheet: Sheet;
  hasNames: boolean;
  copies: number;
  isRtl: boolean;
  /** The title that the PDF reader shows. */
  title: string;
}

/** One code with its name. Copies of it use the same objects in the file. */
interface LabelObjects {
  drawing: CodeDrawing;
  code: PDFRef;
  name: { picture: PDFRef; box: NamePicture["box"] } | null;
}

export async function makeSheetPdf(
  entries: readonly CodeEntry[],
  design: CodeDesign,
  { sheet, hasNames, copies, isRtl, title }: SheetOptions,
  onProgress: OnProgress,
  signal?: AbortSignal,
): Promise<Blob> {
  const paper = PAPER_SIZES[sheet.paper];
  const parts = getLabelParts(sheet, hasNames, isRtl);
  const makeMatrix = await loadMatrixMaker();
  const pdf = await PDFDocument.create();
  pdf.setTitle(title, { showInWindowTitleBar: true });
  // Without it, some programs make the page smaller, and it misses the stickers.
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const logo = design.logo && (await embedLogo(pdf, design.logo.image));
  const font = parts.name && (await loadNameFont(entries.map(({ row }) => getLabelText(row))));
  const canvas = document.createElement("canvas");
  const pace = createPacer(signal);

  const objects = new Map<CodeEntry, LabelObjects>();
  for (const [index, entry] of entries.entries()) {
    const drawing = getCodeDrawing(makeMatrix(entry.data, getLevel(design)), design.logo);
    const name =
      parts.name && font && makeNamePicture(canvas, getLabelText(entry.row), font, parts.name);
    objects.set(entry, {
      drawing,
      code: addCode(pdf, drawing, design.color),
      name: name && { picture: addPicture(pdf, name), box: name.box },
    });
    onProgress(index + 1);
    await pace();
  }

  const perPage = sheet.columns * sheet.rows;
  let page: PDFPage | null = null;
  for (const [index, entry] of repeatEntries(entries, copies).entries()) {
    if (index % perPage === 0 || !page) {
      page = pdf.addPage([paper.width * POINTS_PER_MM, paper.height * POINTS_PER_MM]);
      drawCutLines(page, sheet);
      await pace();
    }
    const place = getLabelPlace(sheet, index % perPage, isRtl);
    drawLabel(page, objects.get(entry)!, logo, parts, place);
  }
  // The library takes a break with a timer, and in a hidden tab each timer waits
  // one second.
  const isHidden = document.visibilityState === "hidden";
  const bytes = await pdf.save({ objectsPerTick: isHidden ? Infinity : 100 });
  signal?.throwIfAborted();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}

/** The dark squares as one object of the file. One unit is one square, and y
 * goes up. */
function addCode(pdf: PDFDocument, { side, bars }: CodeDrawing, color: string): PDFRef {
  const form = pdf.context.formXObject(
    [
      setFillingColor(toPdfColor(color)),
      // One path: with one for each bar, some readers show thin lines.
      ...bars.map(({ x, y, width, height }) => rectangle(x, side - y - height, width, height)),
      fill(),
    ],
    { BBox: [0, 0, side, side], Resources: {} },
  );
  return pdf.context.register(form);
}

function addPicture(pdf: PDFDocument, { width, height, pixels }: NamePicture): PDFRef {
  return pdf.context.register(
    pdf.context.flateStream(pixels, {
      Type: "XObject",
      Subtype: "Image",
      Width: width,
      Height: height,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
    }),
  );
}

function embedLogo(pdf: PDFDocument, image: string): Promise<PDFImage> {
  return image.startsWith("data:image/png") ? pdf.embedPng(image) : pdf.embedJpg(image);
}

function drawLabel(
  page: PDFPage,
  { drawing, code, name }: LabelObjects,
  logo: PDFImage | null,
  parts: ReturnType<typeof getLabelParts>,
  label: { x: number; y: number },
) {
  const pageHeight = page.getHeight();
  /** Draws an object with a width and a height of 1 unit, or of `units`. */
  const draw = (
    object: PDFRef,
    box: { x: number; y: number; width: number; height: number },
    units = 1,
  ) => {
    const scale = POINTS_PER_MM / units;
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(
        box.width * scale,
        0,
        0,
        box.height * scale,
        (label.x + box.x) * POINTS_PER_MM,
        pageHeight - (label.y + box.y + box.height) * POINTS_PER_MM,
      ),
      drawObject(page.node.newXObject("Label", object)),
      popGraphicsState(),
    );
  };
  draw(code, { ...parts.code, height: parts.code.width }, drawing.side);
  if (logo && drawing.logo) {
    const square = parts.code.width / drawing.side;
    draw(logo.ref, {
      x: parts.code.x + drawing.logo.x * square,
      y: parts.code.y + drawing.logo.y * square,
      width: drawing.logo.width * square,
      height: drawing.logo.height * square,
    });
  }
  if (name) draw(name.picture, name.box);
}

function drawCutLines(page: PDFPage, sheet: Sheet) {
  const lines = getCutLines(sheet);
  if (lines.length === 0) return;
  const pageHeight = page.getHeight();
  page.pushOperators(
    pushGraphicsState(),
    setStrokingColor(grayscale(0.65)),
    setLineWidth(0.4),
    ...lines.flatMap(([x1, y1, x2, y2]) => [
      moveTo(x1 * POINTS_PER_MM, pageHeight - y1 * POINTS_PER_MM),
      lineTo(x2 * POINTS_PER_MM, pageHeight - y2 * POINTS_PER_MM),
    ]),
    stroke(),
    popGraphicsState(),
  );
}

/** Gray and black get the gray color space: a printer then uses only black ink. */
function toPdfColor(color: string) {
  const [red, green, blue] = [1, 3, 5].map(
    (index) => Number.parseInt(color.slice(index, index + 2), 16) / 255,
  );
  return red === green && green === blue ? grayscale(red) : rgb(red, green, blue);
}
