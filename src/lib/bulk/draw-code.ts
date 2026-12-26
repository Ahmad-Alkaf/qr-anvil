import { QUIET_ZONE } from "./code-size";
import type { CodeMatrix } from "./code-matrix";

export interface CodeLogo {
  /** A PNG or a JPEG as a data: URL. */
  image: string;
  width: number;
  height: number;
}

export interface CodeDesign {
  /** "#rrggbb". The background is always white, because the codes are for paper. */
  color: string;
  logo: CodeLogo | null;
}

/** Below this contrast with the paper, readers do not find the squares. */
export const MIN_READABLE_CONTRAST = 1.25;

/** A rectangle in squares of the code. (0, 0) is the corner of the white border. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The side of the logo, as a part of the side of the code. */
const LOGO_PART = 0.24;
/** The empty squares between the logo and the code. */
const LOGO_MARGIN = 1;

/** The dark squares as rows of rectangles, and the place of the logo. */
export interface CodeDrawing {
  /** The squares on one side, with the white border. */
  side: number;
  bars: Box[];
  logo: Box | null;
}

export function getCodeDrawing(matrix: CodeMatrix, logo: CodeLogo | null): CodeDrawing {
  const { size, isDark } = matrix;
  const logoBox = logo && getLogoBox(size, logo);
  const isFree = (row: number, column: number) =>
    logoBox !== null &&
    column >= Math.floor(logoBox.x - LOGO_MARGIN) &&
    column < Math.ceil(logoBox.x + logoBox.width + LOGO_MARGIN) &&
    row >= Math.floor(logoBox.y - LOGO_MARGIN) &&
    row < Math.ceil(logoBox.y + logoBox.height + LOGO_MARGIN);

  const bars: Box[] = [];
  for (let row = 0; row < size; row++) {
    let start = -1;
    for (let column = 0; column <= size; column++) {
      const isFilled = column < size && isDark(row, column) && !isFree(row, column);
      if (isFilled && start < 0) start = column;
      if (!isFilled && start >= 0) {
        bars.push({ x: start + QUIET_ZONE, y: row + QUIET_ZONE, width: column - start, height: 1 });
        start = -1;
      }
    }
  }
  return {
    side: size + 2 * QUIET_ZONE,
    bars,
    logo: logoBox && { ...logoBox, x: logoBox.x + QUIET_ZONE, y: logoBox.y + QUIET_ZONE },
  };
}

/** The logo keeps its proportions, in the center. */
function getLogoBox(size: number, { width, height }: CodeLogo): Box {
  const scale = (size * LOGO_PART) / Math.max(width, height);
  const box = { width: width * scale, height: height * scale };
  return { ...box, x: (size - box.width) / 2, y: (size - box.height) / 2 };
}

/** An SVG with one path for all squares, so no thin lines show between them. */
export function toSvg(drawing: CodeDrawing, { color, logo }: CodeDesign, width: number): string {
  const { side, bars, logo: box } = drawing;
  const path = bars.map(({ x, y, width: length }) => `M${x} ${y}h${length}v1h-${length}z`).join("");
  const image =
    logo && box
      ? `<image x="${round(box.x)}" y="${round(box.y)}" width="${round(box.width)}" height="${round(box.height)}" href="${logo.image}"/>`
      : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 0 ${side} ${side}">` +
    `<path fill="#ffffff" d="M0 0h${side}v${side}H0z"/>` +
    `<path fill="${color}" shape-rendering="crispEdges" d="${path}"/>${image}</svg>`
  );
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Draws the code in a square of the canvas. `logoImage` is the loaded picture
 * of the logo. */
export function drawCode(
  context: CanvasRenderingContext2D,
  drawing: CodeDrawing,
  color: string,
  logoImage: CanvasImageSource | null,
  place: { x: number; y: number; width: number },
) {
  const { side, bars, logo } = drawing;
  const scale = place.width / side;
  context.fillStyle = "#ffffff";
  context.fillRect(place.x, place.y, place.width, place.width);
  context.fillStyle = color;
  // One path: with one fill for each bar, thin lines show between the rows
  // when a square is not a whole number of pixels.
  context.beginPath();
  for (const { x, y, width, height } of bars) {
    context.rect(place.x + x * scale, place.y + y * scale, width * scale, height * scale);
  }
  context.fill();
  if (logo && logoImage) {
    context.imageSmoothingQuality = "high";
    context.drawImage(
      logoImage,
      place.x + logo.x * scale,
      place.y + logo.y * scale,
      logo.width * scale,
      logo.height * scale,
    );
  }
}

/** The smallest side of a PNG file in pixels. */
const MIN_PNG_SIDE = 1000;

/** The side of the PNG file: each square of the code has whole pixels. */
export function getPngSide(side: number): number {
  return Math.ceil(MIN_PNG_SIDE / side) * side;
}
