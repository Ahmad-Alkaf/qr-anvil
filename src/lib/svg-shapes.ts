/**
 * Reads the SVG of a QR code (from qr-code-styling and `applySmoothLogoSize`)
 * as filled shapes, for a file format that has its own drawing commands.
 *
 * The SVG has one rectangle for each color, and a clip path cuts the dots or
 * a corner out of it. Here the clip path becomes the shape. The library turns
 * a shape around its center, and all of its curves are parts of circles.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Absolute points: x and y of the end, and before them the two control
 * points of a curve. */
export type PathStep =
  | { command: "move" | "line"; points: [number, number] }
  | { command: "curve"; points: [number, number, number, number, number, number] }
  | { command: "close"; points: [] };

export interface Shape {
  color: string;
  path: PathStep[];
  /** The place of the logo, without dots. */
  hole: Rect | null;
}

export interface CodeShapes {
  /** The side of the square image. */
  size: number;
  /** From the back to the front. */
  shapes: Shape[];
  /** The logo is larger than its frame when its edges are cut off. */
  logo: { image: Rect; frame: Rect } | null;
}

type Point = [number, number];
type Turn = (point: Point) => Point;

export function readCodeShapes(svg: SVGSVGElement): CodeShapes {
  const elements = Array.from(svg.children);
  const definitions = elements
    .filter(({ tagName }) => tagName === "defs")
    .flatMap((defs) => Array.from(defs.children));
  const follow = (element: Element, attribute: string) => {
    const id = /#([^')]+)/.exec(element.getAttribute(attribute) ?? "")?.[1];
    const target = definitions.find((definition) => definition.getAttribute("id") === id);
    return target ? Array.from(target.children) : [];
  };

  const shapes = elements
    .filter(({ tagName }) => tagName === "rect")
    .filter((element) => element.getAttribute("fill") !== "transparent")
    .map((element) => {
      const maskRects = follow(element, "mask");
      const hole = maskRects.find((rect) => rect.getAttribute("fill") === "black");
      return {
        color: element.getAttribute("fill") ?? "",
        path: follow(element, "clip-path").flatMap(readPath),
        hole: hole ? readRect(hole) : null,
      };
    });

  const image = elements.find(({ tagName }) => tagName === "image");
  const frame = image && follow(image, "clip-path")[0];
  return {
    size: readNumber(svg, "width"),
    shapes,
    logo: image ? { image: readRect(image), frame: readRect(frame ?? image) } : null,
  };
}

function readNumber(element: Element, attribute: string): number {
  const value = Number.parseFloat(element.getAttribute(attribute) ?? "");
  if (Number.isNaN(value)) throw new Error(`The QR image has a shape without "${attribute}".`);
  return value;
}

function readRect(element: Element): Rect {
  return {
    x: readNumber(element, "x"),
    y: readNumber(element, "y"),
    width: readNumber(element, "width"),
    height: readNumber(element, "height"),
  };
}

/** The steps around one `rect`, `circle`, or `path`. */
function readPath(element: Element): PathStep[] {
  const turn = readTurn(element);
  switch (element.tagName) {
    case "rect": {
      const { x, y, width, height } = readRect(element);
      return readPathData(`M ${x} ${y} h ${width} v ${height} h ${-width} z`, turn);
    }
    case "circle": {
      const r = readNumber(element, "r");
      const start = `M ${readNumber(element, "cx") - r} ${readNumber(element, "cy")}`;
      return readPathData(
        `${start} a ${r} ${r} 0 0 1 ${2 * r} 0 a ${r} ${r} 0 0 1 ${-2 * r} 0 z`,
        turn,
      );
    }
    case "path":
      return readPathData(element.getAttribute("d") ?? "", turn);
    default:
      throw new Error(`The QR image has an unknown shape: ${element.tagName}`);
  }
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Reads "rotate(90,253.5,23.5)". */
function readTurn(element: Element): Turn {
  const numbers = (element.getAttribute("transform") ?? "").match(/-?[\d.]+/g)?.map(Number);
  if (!numbers) return (point) => point;
  const [degrees, centerX, centerY] = numbers;
  const cos = Math.cos((degrees * Math.PI) / 180);
  const sin = Math.sin((degrees * Math.PI) / 180);
  return ([x, y]) => [
    centerX + (x - centerX) * cos - (y - centerY) * sin,
    centerY + (x - centerX) * sin + (y - centerY) * cos,
  ];
}

/** The commands that qr-code-styling writes, with the count of their numbers. */
const COMMANDS: Record<string, number> = { M: 2, m: 2, h: 1, v: 1, a: 7, z: 0, Z: 0 };

function readPathData(data: string, turn: Turn): PathStep[] {
  const steps: PathStep[] = [];
  const add = (command: "move" | "line" | "curve", ...points: Point[]) => {
    const numbers = points.flatMap((point) => turn(point)).map(round);
    steps.push({ command, points: numbers } as PathStep);
  };
  let start: Point = [0, 0];
  let [x, y] = start;
  for (const [, command, text] of data.matchAll(/([a-z])([^a-z]*)/gi)) {
    const numbers = text.match(/-?[\d.]+/g)?.map(Number) ?? [];
    if (numbers.length !== COMMANDS[command]) {
      throw new Error(`The QR image has an unknown path command: ${command}${text}`);
    }
    switch (command) {
      case "M":
      case "m":
        [x, y] = command === "M" ? numbers : [x + numbers[0], y + numbers[1]];
        start = [x, y];
        add("move", start);
        break;
      case "h":
      case "v":
        if (command === "h") x += numbers[0];
        else y += numbers[0];
        add("line", [x, y]);
        break;
      case "a": {
        const [radius, , , isLarge, isClockwise, dx, dy] = numbers;
        const end: Point = [x + dx, y + dy];
        for (const curve of getArcCurves([x, y], end, radius, !!isLarge, !!isClockwise)) {
          add("curve", ...curve);
        }
        [x, y] = end;
        break;
      }
      default:
        [x, y] = start;
        steps.push({ command: "close", points: [] });
    }
  }
  return steps;
}

/** A part of a circle as Bezier curves of 90 degrees at most. */
function getArcCurves(
  [x1, y1]: Point,
  [x2, y2]: Point,
  radius: number,
  isLarge: boolean,
  isClockwise: boolean,
): [Point, Point, Point][] {
  const distance = Math.hypot(x2 - x1, y2 - y1);
  // Rounded numbers can put the ends a little too far apart.
  const r = Math.max(radius, distance / 2);
  const height = Math.sqrt(r * r - (distance * distance) / 4) / distance;
  const side = isLarge === isClockwise ? -1 : 1;
  const centerX = (x1 + x2) / 2 - side * height * (y2 - y1);
  const centerY = (y1 + y2) / 2 + side * height * (x2 - x1);

  const from = Math.atan2(y1 - centerY, x1 - centerX);
  let sweep = Math.atan2(y2 - centerY, x2 - centerX) - from;
  if (isClockwise && sweep < 0) sweep += 2 * Math.PI;
  if (!isClockwise && sweep > 0) sweep -= 2 * Math.PI;

  const count = Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-6);
  const step = sweep / count;
  const reach = (4 / 3) * Math.tan(step / 4) * r;
  return Array.from({ length: count }, (_, index) => {
    const a = from + index * step;
    const b = a + step;
    const startPoint: Point = [centerX + r * Math.cos(a), centerY + r * Math.sin(a)];
    const endPoint: Point = [centerX + r * Math.cos(b), centerY + r * Math.sin(b)];
    return [
      [startPoint[0] - reach * Math.sin(a), startPoint[1] + reach * Math.cos(a)],
      [endPoint[0] + reach * Math.sin(b), endPoint[1] - reach * Math.cos(b)],
      index === count - 1 ? [x2, y2] : endPoint,
    ];
  });
}
