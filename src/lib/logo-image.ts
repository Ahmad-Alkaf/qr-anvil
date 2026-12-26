import { getPreparedLogoSize } from "./qr-styling-options";

/**
 * Prepares an uploaded logo in the browser. The private functions in
 * `components/qr/qr-generator.tsx` do a similar work. This one gives the cause
 * of an error, so that each language can show its own text, and it never puts
 * a large original in the files: an SVG holds the picture two times.
 */

const LOGO_FILE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_LOGO_FILE_SIZE = 5 * 1024 * 1024;
/** Same limit as `logoUrl` in `qrGenerateSchema`. */
export const MAX_LOGO_DATA_URL_LENGTH = 750_000;
const MAX_PREVIEW_LOGO_SIDE = 768;
/** An SVG or PDF print of 10 cm shows the logo with 700 dots per inch or more. */
const LOGO_SIDES = [1024, 768, 512];
/** The original file can be larger. With 2,000 dots, a square logo of the
 * largest size has more than 500 dots per inch in a print of 20 cm. */
const PDF_LOGO_SIDES = [2000, ...LOGO_SIDES];
const JPEG_QUALITIES = [0.92, 0.85, 0.75] as const;

export type LogoProblem = "type" | "size" | "unreadable" | "too-detailed";

export class LogoError extends Error {
  constructor(public readonly problem: LogoProblem) {
    super(`The logo cannot be used: ${problem}`);
    this.name = "LogoError";
  }
}

export interface PreparedLogo {
  /** A small copy for the preview. */
  preview: string;
  /** The picture in the files and in the account. Always a PNG or a JPEG that
   * fits in the limit of the API: not each design program shows WebP. */
  image: string;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new LogoError("unreadable"));
    reader.readAsDataURL(blob);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new LogoError("unreadable"));
    image.src = url;
  });
}

async function loadFile(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await loadImage(objectUrl);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function drawImage(image: HTMLImageElement, maxSide: number): HTMLCanvasElement {
  const { width, height } = getPreparedLogoSize(
    image.naturalWidth,
    image.naturalHeight,
    maxSide,
  );
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new LogoError("unreadable");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  type: "image/png" | "image/jpeg",
  quality?: number,
): Promise<string> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new LogoError("unreadable"))),
      type,
      quality,
    );
  }).then(readAsDataUrl);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * False for a PNG file that ends before its last part, for example after a
 * download that stopped. Browsers show the first lines of such a picture and
 * give no error.
 */
export function isCompletePng(file: ArrayBuffer): boolean {
  const view = new DataView(file);
  const isPng =
    file.byteLength > PNG_SIGNATURE.length &&
    PNG_SIGNATURE.every((byte, index) => view.getUint8(index) === byte);
  // A picture of another type with a wrong file name.
  if (!isPng) return true;
  // Each part has its length, a name of 4 letters, the data, and a checksum.
  let position = PNG_SIGNATURE.length;
  while (position + 12 <= file.byteLength) {
    const end = position + 12 + view.getUint32(position);
    if (view.getUint32(position + 4) === 0x49454e44 /* IEND */) return end <= file.byteLength;
    position = end;
  }
  return false;
}

function hasTransparency(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d");
  if (!context) return false;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let index = 3; index < data.length; index += 4) if (data[index] < 255) return true;
  return false;
}

/** The largest copy that fits in the limit, which is the one of the API. */
async function makeSmallCopy(
  image: HTMLImageElement,
  sides = LOGO_SIDES,
  maxLength = MAX_LOGO_DATA_URL_LENGTH,
): Promise<string> {
  for (const side of sides) {
    const canvas = drawImage(image, side);
    const png = await encodeCanvas(canvas, "image/png");
    if (png.length <= maxLength) return png;
    if (hasTransparency(canvas)) continue;
    for (const quality of JPEG_QUALITIES) {
      const jpeg = await encodeCanvas(canvas, "image/jpeg", quality);
      if (jpeg.length <= maxLength) return jpeg;
    }
  }
  throw new LogoError("too-detailed");
}

async function checkLogoFile(file: File) {
  if (!LOGO_FILE_TYPES.has(file.type)) throw new LogoError("type");
  if (file.size > MAX_LOGO_FILE_SIZE) throw new LogoError("size");
  if (!isCompletePng(await file.arrayBuffer())) throw new LogoError("unreadable");
}

export async function prepareLogo(file: File): Promise<PreparedLogo> {
  await checkLogoFile(file);
  const [image, original] = await Promise.all([loadFile(file), readAsDataUrl(file)]);
  const canKeepOriginal =
    file.type !== "image/webp" && original.length <= MAX_LOGO_DATA_URL_LENGTH;
  return {
    preview: await encodeCanvas(drawImage(image, MAX_PREVIEW_LOGO_SIDE), "image/png"),
    image: canKeepOriginal ? original : await makeSmallCopy(image),
  };
}

/** The logo of a label is small, and each code of a list keeps its own copy. */
const LIST_LOGO_SIDES = [512, 384, 256, 128];
const MAX_LIST_LOGO_LENGTH = 150_000;

/** The logo for all codes of a list, with its proportions. Always a new copy,
 * so that it is a PNG or a JPEG that stands as its camera data says. */
export async function prepareListLogo(file: File) {
  await checkLogoFile(file);
  const image = await loadFile(file);
  return {
    image: await makeSmallCopy(image, LIST_LOGO_SIDES, MAX_LIST_LOGO_LENGTH),
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
}

/**
 * The logo of a PDF, as a PNG or a JPEG. It is a new copy: a PDF cannot hold a
 * WebP picture, and PDF readers do not turn a photo as its camera data says.
 */
export async function prepareLogoForPdf(logo: string): Promise<string> {
  return makeSmallCopy(await loadImage(logo), PDF_LOGO_SIDES);
}
