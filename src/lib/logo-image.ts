import { getPreparedLogoSize } from "./qr-styling-options";

/**
 * Prepares an uploaded logo in the browser. It does the same work as the
 * private functions in `components/qr/qr-generator.tsx`, but it gives the
 * cause of an error, so that each language can show its own text.
 */

const LOGO_FILE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_LOGO_FILE_SIZE = 5 * 1024 * 1024;
/** Same limit as `logoUrl` in `qrGenerateSchema`. */
export const MAX_LOGO_DATA_URL_LENGTH = 750_000;
const MAX_PREVIEW_LOGO_SIDE = 768;
const STORED_LOGO_SIDES = [1536, 1280, 1024, 768, 640, 512] as const;
const STORED_LOGO_QUALITIES = [0.98, 0.94, 0.9, 0.86, 0.78, 0.7] as const;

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
  /** The uploaded file, for the downloads. */
  master: string;
  /** The copy that fits in the limit of the API. */
  stored: string;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new LogoError("unreadable"));
    reader.readAsDataURL(blob);
  });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new LogoError("unreadable"));
    };
    image.src = objectUrl;
  });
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
  type: "image/png" | "image/webp",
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

/** The largest and best copy that fits in the limit of the API. */
async function makeStoredCopy(image: HTMLImageElement): Promise<string> {
  for (const side of STORED_LOGO_SIDES) {
    const canvas = drawImage(image, side);
    const png = await encodeCanvas(canvas, "image/png");
    if (png.length <= MAX_LOGO_DATA_URL_LENGTH) return png;
    for (const quality of STORED_LOGO_QUALITIES) {
      const webp = await encodeCanvas(canvas, "image/webp", quality);
      if (webp.length <= MAX_LOGO_DATA_URL_LENGTH) return webp;
    }
  }
  throw new LogoError("too-detailed");
}

export async function prepareLogo(file: File): Promise<PreparedLogo> {
  if (!LOGO_FILE_TYPES.has(file.type)) throw new LogoError("type");
  if (file.size > MAX_LOGO_FILE_SIZE) throw new LogoError("size");

  const [image, master] = await Promise.all([loadImage(file), readAsDataUrl(file)]);
  return {
    preview: await encodeCanvas(drawImage(image, MAX_PREVIEW_LOGO_SIDE), "image/png"),
    master,
    stored:
      master.length <= MAX_LOGO_DATA_URL_LENGTH ? master : await makeStoredCopy(image),
  };
}
