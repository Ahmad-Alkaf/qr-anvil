import type { LabelParts } from "./sheet";
import {
  fitText,
  getDirection,
  getLineHeight,
  keepNumberOrder,
  type MeasureText,
} from "./name-text";

type NamePlace = NonNullable<LabelParts["name"]>;

const FONT_WEIGHT = 600;
/** The widths are measured with large letters, and then made smaller. */
const MEASURE_SIZE = 100;
const MM_PER_INCH = 25.4;
/** Printers of an office have 600 dots per inch. */
const DOTS_PER_INCH = 600;
/** A larger picture needs too much memory on a phone. A name that is so wide
 * has large letters, and they stay sharp. */
const MAX_PICTURE_WIDTH = 2400;

export interface NameFont {
  /** The CSS value with the fonts of the page. */
  family: string;
  measure: MeasureText;
}

/** The font of the page. It waits until the letters of these names are loaded. */
export async function loadNameFont(names: readonly string[]): Promise<NameFont> {
  const family = getComputedStyle(document.body).fontFamily;
  const font = `${FONT_WEIGHT} ${MEASURE_SIZE}px ${family}`;
  // Without the font, the browser uses another one from the device.
  await document.fonts?.load(font, names.join("").slice(0, 5000)).catch(() => []);
  const context = document.createElement("canvas").getContext("2d");
  if (!context) throw new Error("The browser gives no canvas.");
  context.font = font;
  return {
    family,
    measure: (text, fontSize) => (context.measureText(text).width / MEASURE_SIZE) * fontSize,
  };
}

/** The lines of a name, and the box around them in the place of the name. */
interface PlacedName {
  lines: string[];
  fontSize: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The free space around the letters: parts of a letter can be outside of its
 * width. */
const LETTER_SPACE = 0.25;

function placeName(name: string, { measure }: NameFont, place: NamePlace): PlacedName {
  // Beside the code, all names start at the same line, and the space before
  // them is in the white border of the code.
  const sides = place.align === "center" ? 2 : 1;
  const { lines, fontSize } = fitText(
    name,
    place,
    (text, size) => measure(text, size) + sides * LETTER_SPACE * size,
  );
  const space = fontSize * LETTER_SPACE;
  const width = Math.max(...lines.map((line) => measure(line, fontSize))) + 2 * space;
  const height = Math.min(place.height, lines.length * getLineHeight(fontSize) + 2 * space);
  const free = place.width - width;
  return {
    lines,
    fontSize,
    x: place.x + { left: -space, center: free / 2, right: free + space }[place.align],
    y: place.y + (place.height - height) / 2,
    width,
    height,
  };
}

/** The browser joins Arabic letters and sets the sequence of a text with two
 * directions. `scale` is the pixels in one mm. */
function drawLines(
  context: CanvasRenderingContext2D,
  name: string,
  { lines, fontSize, x, y, width, height }: PlacedName,
  { family }: NameFont,
  align: NamePlace["align"],
  scale: number,
) {
  const lineHeight = getLineHeight(fontSize);
  const space = fontSize * LETTER_SPACE;
  const top = (height - lines.length * lineHeight) / 2;
  context.fillStyle = "#000000";
  context.font = `${FONT_WEIGHT} ${fontSize * scale}px ${family}`;
  context.direction = getDirection(name);
  context.textBaseline = "middle";
  context.textAlign = align;
  const anchor = { left: space, center: width / 2, right: width - space }[align];
  lines.forEach((line, index) => {
    context.fillText(
      keepNumberOrder(name, line),
      (x + anchor) * scale,
      (y + top + (index + 0.5) * lineHeight) * scale,
    );
  });
}

/** Draws the name in its place on a picture of the sheet. */
export function drawName(
  context: CanvasRenderingContext2D,
  name: string,
  font: NameFont,
  place: NamePlace,
  scale: number,
) {
  drawLines(context, name, placeName(name, font, place), font, place.align, scale);
}

export interface NamePicture {
  /** The place on the label, in mm. */
  box: { x: number; y: number; width: number; height: number };
  /** The size in pixels. */
  width: number;
  height: number;
  /** One byte for each pixel: 0 is black, 255 is white. */
  pixels: Uint8Array<ArrayBuffer>;
}

/** The name as a gray picture for a PDF, which cannot join Arabic letters. */
export function makeNamePicture(
  canvas: HTMLCanvasElement,
  name: string,
  font: NameFont,
  place: NamePlace,
): NamePicture {
  const placed = placeName(name, font, place);
  const scale = Math.min(DOTS_PER_INCH / MM_PER_INCH, MAX_PICTURE_WIDTH / placed.width);
  canvas.width = Math.ceil(placed.width * scale);
  canvas.height = Math.ceil(placed.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("The browser gives no canvas.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawLines(context, name, { ...placed, x: 0, y: 0 }, font, place.align, scale);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const pixels = new Uint8Array(canvas.width * canvas.height);
  for (let index = 0; index < pixels.length; index++) {
    const start = index * 4;
    // An emoji has colors.
    pixels[index] = data[start] * 0.299 + data[start + 1] * 0.587 + data[start + 2] * 0.114;
  }
  const { x, y } = placed;
  // The picture has whole pixels, so it can be a little larger than the text.
  const box = { x, y, width: canvas.width / scale, height: canvas.height / scale };
  return { box, width: canvas.width, height: canvas.height, pixels };
}
