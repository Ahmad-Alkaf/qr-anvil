import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
} from "pdf-lib";
import sharp from "sharp";

type Matrix = [number, number, number, number, number, number];

function multiply([a, b, c, d, e, f]: Matrix, [A, B, C, D, E, F]: Matrix): Matrix {
  return [
    a * A + b * C,
    a * B + b * D,
    c * A + d * C,
    c * B + d * D,
    e * A + f * C + E,
    e * B + f * D + F,
  ];
}

/** An embedded picture as a PNG data: URL. */
async function readPicture(picture: PDFRawStream) {
  const number = (stream: PDFRawStream, name: string) =>
    stream.dict.lookup(PDFName.of(name), PDFNumber).asNumber();
  const [width, height] = [number(picture, "Width"), number(picture, "Height")];
  if (picture.dict.lookup(PDFName.of("Filter"))?.toString() === "/DCTDecode") {
    const jpeg = Buffer.from(picture.contents).toString("base64");
    return { width, height, url: `data:image/jpeg;base64,${jpeg}` };
  }
  let image = sharp(decodePDFRawStream(picture).decode(), {
    raw: { width, height, channels: 3 },
  });
  const mask = picture.dict.lookup(PDFName.of("SMask"));
  if (mask instanceof PDFRawStream) {
    image = image.joinChannel(Buffer.from(decodePDFRawStream(mask).decode()), {
      raw: { width, height, channels: 1 },
    });
  }
  return {
    width,
    height,
    url: `data:image/png;base64,${(await image.png().toBuffer()).toString("base64")}`,
  };
}

/**
 * Draws the first page of a PDF as an SVG, so a test can look at the result.
 * It knows only the operators that a code needs, and it stops at another one.
 */
export async function pdfToSvg(file: Uint8Array) {
  const page = (await PDFDocument.load(file)).getPage(0);
  const contents = page.node.Contents();
  const streams =
    contents instanceof PDFArray
      ? contents.asArray().map((ref) => page.doc.context.lookup(ref) as PDFRawStream)
      : [contents as PDFRawStream];
  const source = streams
    .map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString("latin1"))
    .join("\n");

  const pictures = new Map<string, Awaited<ReturnType<typeof readPicture>>>();
  const objects = page.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  for (const name of objects?.keys() ?? []) {
    pictures.set(name.toString(), await readPicture(objects!.lookup(name) as PDFRawStream));
  }

  const { width, height } = page.getSize();
  let state = { matrix: [1, 0, 0, -1, 0, height] as Matrix, fill: "#000000", clips: [] as string[] };
  const states: (typeof state)[] = [];
  const definitions: string[] = [];
  const elements: string[] = [];
  let path = "";
  let fills = 0;
  let clipRule: string | null = null;
  let numbers: number[] = [];
  let name = "";

  const draw = (element: string) => {
    elements.push(state.clips.reduce((inner, id) => `<g clip-path="url(#${id})">${inner}</g>`, element));
  };
  const toHex = (values: number[]) =>
    `#${values.map((value) => Math.round(value * 255).toString(16).padStart(2, "0")).join("")}`;

  for (const token of source.split(/\s+/).filter(Boolean)) {
    if (/^-?[\d.]+$/.test(token)) {
      numbers.push(Number(token));
      continue;
    }
    if (token.startsWith("/")) {
      name = token;
      continue;
    }
    const transform = () => `transform="matrix(${state.matrix.join(" ")})"`;
    switch (token) {
      case "q":
        states.push({ ...state });
        break;
      case "Q":
        state = states.pop()!;
        break;
      case "cm":
        state = { ...state, matrix: multiply(numbers as Matrix, state.matrix) };
        break;
      case "re": {
        const [x, y, w, h] = numbers;
        path += `M${x} ${y}h${w}v${h}h${-w}z`;
        break;
      }
      case "m":
      case "l":
      case "c":
        path += `${token.toUpperCase()}${numbers.join(" ")}`;
        break;
      case "h":
        path += "z";
        break;
      case "g":
        state = { ...state, fill: toHex([numbers[0], numbers[0], numbers[0]]) };
        break;
      case "rg":
        state = { ...state, fill: toHex(numbers) };
        break;
      case "W":
      case "W*":
        clipRule = token === "W" ? "nonzero" : "evenodd";
        break;
      case "f":
      case "n":
        if (token === "f") {
          draw(`<path d="${path}" fill="${state.fill}" ${transform()}/>`);
          fills++;
        }
        if (clipRule) {
          const id = `clip-${definitions.length}`;
          definitions.push(
            `<clipPath id="${id}"><path d="${path}" clip-rule="${clipRule}" ${transform()}/></clipPath>`,
          );
          state = { ...state, clips: [...state.clips, id] };
          clipRule = null;
        }
        path = "";
        break;
      case "Do": {
        const picture = pictures.get(name)!;
        // A picture fills the square from 0 to 1, with its first line at the top.
        const matrix = multiply(
          [1 / picture.width, 0, 0, -1 / picture.height, 0, 1],
          state.matrix,
        );
        draw(
          `<image href="${picture.url}" width="${picture.width}" height="${picture.height}" transform="matrix(${matrix.join(" ")})"/>`,
        );
        break;
      }
      default:
        throw new Error(`Unknown PDF operator: ${token}`);
    }
    numbers = [];
  }
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${definitions.join("")}</defs>${elements.join("")}</svg>`,
    fills,
    pictures: [...pictures.values()],
  };
}
