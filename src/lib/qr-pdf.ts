/** The PDF files of a QR code. Import this file with `import()`: pdf-lib is
 * large, and only a PDF download needs it. */
import {
  appendBezierCurve,
  clip,
  clipEvenOdd,
  closePath,
  concatTransformationMatrix,
  endPath,
  fill,
  grayscale,
  lineTo,
  moveTo,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingColor,
  type PDFImage,
  type PDFOperator,
  type PDFPage,
} from "pdf-lib";
import { prepareLogoForPdf } from "./logo-image";
import { readCodeShapes, type PathStep, type Rect } from "./svg-shapes";

/** The white border around the image. One unit is 1/72 inch, so the code of
 * 600 units is 21 cm wide. */
const PADDING = 40;

/**
 * The PDF of a code: with its shapes, and when that does not work, with its
 * PNG picture. A file that is less sharp is better than no file.
 */
export async function createPdf(
  svg: SVGSVGElement,
  logoImage: string | null | undefined,
  drawPng: () => Promise<Blob>,
): Promise<Blob> {
  try {
    return await createVectorPdf(svg, logoImage);
  } catch (error) {
    console.error("The PDF holds a picture, because its shapes failed.", error);
    return createPicturePdf(await drawPng());
  }
}

async function createPicturePdf(pngBlob: Blob): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
  const pngImage = await pdfDoc.embedPng(pngBytes);
  const pageW = pngImage.width + PADDING * 2;
  const pageH = pngImage.height + PADDING * 2;
  const page = pdfDoc.addPage([pageW, pageH]);
  page.drawImage(pngImage, {
    x: PADDING,
    y: PADDING,
    width: pngImage.width,
    height: pngImage.height,
  });
  return toBlob(pdfDoc);
}

/** The shapes of the SVG are sharp at each print size. The logo is a picture
 * with its own resolution. */
async function createVectorPdf(
  svg: SVGSVGElement,
  logoImage: string | null | undefined,
): Promise<Blob> {
  const code = readCodeShapes(svg);
  const pdfDoc = await PDFDocument.create();
  const pageSide = code.size + PADDING * 2;
  const page = pdfDoc.addPage([pageSide, pageSide]);

  // From here one unit is one unit of the SVG, and y goes down.
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(1, 0, 0, -1, PADDING, PADDING + code.size),
  );
  for (const { color, path, hole } of code.shapes) {
    page.pushOperators(pushGraphicsState());
    if (hole) {
      page.pushOperators(
        rectangle(0, 0, code.size, code.size),
        toRectangle(hole),
        clipEvenOdd(),
        endPath(),
      );
    }
    page.pushOperators(setFillingColor(toPdfColor(color)));
    // One path for all dots: with one path for each, some PDF readers show
    // thin lines between them.
    pushPath(page, path);
    page.pushOperators(fill(), popGraphicsState());
  }
  if (logoImage && code.logo) {
    const logo = await prepareLogoForPdf(logoImage);
    const image = logo.startsWith("data:image/png")
      ? await pdfDoc.embedPng(logo)
      : await pdfDoc.embedJpg(logo);
    const { x, y, width, height } = fitImage(image, code.logo.image);
    page.pushOperators(toRectangle(code.logo.frame), clip(), endPath());
    // A picture has its first line at the top, so it needs y up again.
    page.pushOperators(concatTransformationMatrix(1, 0, 0, -1, 0, 2 * y + height));
    page.drawImage(image, { x, y, width, height });
  }
  page.pushOperators(popGraphicsState());
  return toBlob(pdfDoc);
}

async function toBlob(pdfDoc: PDFDocument): Promise<Blob> {
  return new Blob([new Uint8Array(await pdfDoc.save())], { type: "application/pdf" });
}

/** A browser has a limit for the arguments of one call, and a long content
 * gives more than 100,000 steps. */
const STEPS_FOR_ONE_CALL = 1000;

function pushPath(page: PDFPage, path: PathStep[]) {
  for (let index = 0; index < path.length; index += STEPS_FOR_ONE_CALL) {
    page.pushOperators(...path.slice(index, index + STEPS_FOR_ONE_CALL).map(toOperator));
  }
}

function toOperator({ command, points }: PathStep): PDFOperator {
  switch (command) {
    case "move":
      return moveTo(...points);
    case "line":
      return lineTo(...points);
    case "curve":
      return appendBezierCurve(...points);
    case "close":
      return closePath();
  }
}

function toRectangle({ x, y, width, height }: Rect) {
  return rectangle(x, y, width, height);
}

/** Gray and black get the gray color space: a printer then uses only black
 * ink, and the edges stay sharp. */
function toPdfColor(color: string) {
  const [red, green, blue] = [1, 3, 5].map(
    (index) => Number.parseInt(color.slice(index, index + 2), 16) / 255,
  );
  return red === green && green === blue ? grayscale(red) : rgb(red, green, blue);
}

/** An SVG shows the full picture in the center of its rectangle, and it keeps
 * its proportions. */
function fitImage(image: PDFImage, rect: Rect): Rect {
  const scale = Math.min(rect.width / image.width, rect.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    x: rect.x + (rect.width - width) / 2,
    y: rect.y + (rect.height - height) / 2,
    width,
    height,
  };
}
