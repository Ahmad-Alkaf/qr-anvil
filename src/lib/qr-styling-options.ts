import {
  DEFAULT_LOGO_OVERSCAN,
  LOGO_OVERSCAN_MAX,
  LOGO_SIZE_MAX,
} from "./qr";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface LogoLayoutOptions {
  safeRect: Rect;
  canvasWidth: number;
  canvasHeight: number;
  logoSize: number;
  logoMargin: number;
  logoOverscan: number;
}

interface ApplyLogoOptions {
  logoSize: number;
  logoMargin: number;
  logoOverscan: number;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function roundLayoutValue(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function makeRect(x: number, y: number, width: number, height: number): Rect {
  return {
    x: roundLayoutValue(x),
    y: roundLayoutValue(y),
    width: roundLayoutValue(width),
    height: roundLayoutValue(height),
  };
}

export function getPreparedLogoSize(
  sourceWidth: number,
  sourceHeight: number,
  maxSide: number,
) {
  const scale = Math.min(1, maxSide / Math.max(sourceWidth, sourceHeight));

  return {
    width: Math.max(1, Math.floor(sourceWidth * scale)),
    height: Math.max(1, Math.floor(sourceHeight * scale)),
  };
}

export function getLogoCropRect(
  width: number,
  height: number,
  logoOverscan = DEFAULT_LOGO_OVERSCAN,
) {
  const overscan = 1 + Math.min(LOGO_OVERSCAN_MAX, Math.max(0, logoOverscan));
  const croppedWidth = width * overscan;
  const croppedHeight = height * overscan;

  return makeRect(
    (width - croppedWidth) / 2,
    (height - croppedHeight) / 2,
    croppedWidth,
    croppedHeight,
  );
}

export function getLogoLayout({
  safeRect,
  canvasWidth,
  canvasHeight,
  logoSize,
  logoMargin,
  logoOverscan,
}: LogoLayoutOptions) {
  const sizeScale = Math.min(1, Math.max(0, logoSize / LOGO_SIZE_MAX));
  const frameWidth = safeRect.width * sizeScale;
  const frameHeight = safeRect.height * sizeScale;
  const frameRect = makeRect(
    (canvasWidth - frameWidth) / 2,
    (canvasHeight - frameHeight) / 2,
    frameWidth,
    frameHeight,
  );
  const cropRect = getLogoCropRect(
    frameRect.width,
    frameRect.height,
    logoOverscan,
  );
  const imageRect = makeRect(
    frameRect.x + cropRect.x,
    frameRect.y + cropRect.y,
    cropRect.width,
    cropRect.height,
  );
  const margin = canvasWidth * logoMargin;
  const protectedRect = makeRect(
    frameRect.x - margin,
    frameRect.y - margin,
    frameRect.width + margin * 2,
    frameRect.height + margin * 2,
  );

  return { frameRect, imageRect, protectedRect };
}

function appendRect(parent: SVGElement, rect: Rect, fill?: string) {
  const element = document.createElementNS(SVG_NAMESPACE, "rect");
  element.setAttribute("x", String(rect.x));
  element.setAttribute("y", String(rect.y));
  element.setAttribute("width", String(rect.width));
  element.setAttribute("height", String(rect.height));
  if (fill) element.setAttribute("fill", fill);
  parent.appendChild(element);
}

export function applySmoothLogoSize(
  svg: SVGSVGElement,
  options: ApplyLogoOptions,
) {
  const image = svg.querySelector("image");
  if (!image) return;

  const safeRect = {
    x: Number.parseFloat(image.getAttribute("x") ?? "0"),
    y: Number.parseFloat(image.getAttribute("y") ?? "0"),
    width: Number.parseFloat(image.getAttribute("width") ?? "0"),
    height: Number.parseFloat(image.getAttribute("height") ?? "0"),
  };
  if (safeRect.width <= 0 || safeRect.height <= 0) return;

  const viewBox = svg.viewBox.baseVal;
  const canvasWidth =
    viewBox.width || Number.parseFloat(svg.getAttribute("width") ?? "0");
  const canvasHeight =
    viewBox.height || Number.parseFloat(svg.getAttribute("height") ?? "0");
  if (canvasWidth <= 0 || canvasHeight <= 0) return;

  const layout = getLogoLayout({
    safeRect,
    canvasWidth,
    canvasHeight,
    logoSize: options.logoSize,
    logoMargin: options.logoMargin,
    logoOverscan: options.logoOverscan,
  });

  image.setAttribute("x", String(layout.imageRect.x));
  image.setAttribute("y", String(layout.imageRect.y));
  image.setAttribute("width", String(layout.imageRect.width));
  image.setAttribute("height", String(layout.imageRect.height));

  const defs = svg.querySelector("defs");
  const dotClipPath = svg.querySelector<SVGClipPathElement>(
    'clipPath[id^="clip-path-dot-color-"]',
  );
  const dotColorRect = svg.querySelector<SVGElement>(
    'rect[clip-path*="clip-path-dot-color-"]',
  );
  if (!defs || !dotClipPath || !dotColorRect) {
    throw new Error("The QR logo protection area could not be created.");
  }

  const cropId = `${dotClipPath.id}-logo-crop`;
  const cropPath = document.createElementNS(SVG_NAMESPACE, "clipPath");
  cropPath.setAttribute("id", cropId);
  cropPath.setAttribute("clipPathUnits", "userSpaceOnUse");
  appendRect(cropPath, layout.frameRect);
  defs.appendChild(cropPath);
  image.setAttribute("clip-path", `url(#${cropId})`);

  const maskId = `${dotClipPath.id}-logo-protection`;
  const mask = document.createElementNS(SVG_NAMESPACE, "mask");
  mask.setAttribute("id", maskId);
  mask.setAttribute("maskUnits", "userSpaceOnUse");
  mask.setAttribute("maskContentUnits", "userSpaceOnUse");
  mask.setAttribute("x", "0");
  mask.setAttribute("y", "0");
  mask.setAttribute("width", String(canvasWidth));
  mask.setAttribute("height", String(canvasHeight));
  mask.setAttribute("style", "mask-type:luminance");
  appendRect(mask, makeRect(0, 0, canvasWidth, canvasHeight), "white");
  appendRect(mask, layout.protectedRect, "black");
  defs.appendChild(mask);
  dotColorRect.setAttribute("mask", `url(#${maskId})`);
}

/**
 * The logo is always a data: URL (the upload is read with FileReader, and the
 * API accepts only data: logos), so the SVG can use it as it is. Keep
 * `saveAsBlob` false: with true, qr-code-styling reads the logo again with
 * XMLHttpRequest, the CSP (`connect-src`) blocks that request, and the library
 * promise never settles, so the preview and every download with a logo stop.
 */
export function getLogoOptions(logoImage: string | null | undefined) {
  if (!logoImage) return {};

  return {
    image: logoImage,
    imageOptions: {
      hideBackgroundDots: false,
      imageSize: LOGO_SIZE_MAX,
      margin: 0,
      saveAsBlob: false,
    },
  };
}

/**
 * The text that qr-code-styling must get so that the code holds `content` in
 * UTF-8. The library writes only the low byte of each character: without this,
 * Arabic, Hindi, Chinese, emoji, and the euro sign lose data, and accents
 * become Latin-1 bytes that some readers refuse. Here each character is one
 * UTF-8 byte, so nothing is lost. Phones and other readers find UTF-8 by
 * themselves.
 *
 * ASCII content stays the same string, so its code does not change.
 */
export function toQRByteString(content: string): string {
  return Array.from(new TextEncoder().encode(content), (byte) =>
    String.fromCharCode(byte),
  ).join("");
}

/** Longest wait for one qr-code-styling render before it counts as failed. */
export const QR_RENDER_TIMEOUT_MS = 10_000;

export class QRRenderTimeoutError extends Error {
  constructor() {
    super("The QR code took too long to render.");
    this.name = "QRRenderTimeoutError";
  }
}

/**
 * qr-code-styling sets no `onerror` on the logo image, so a logo that does not
 * decode (for example a data: URL with bytes that are not an image) leaves
 * `getRawData()` pending for ever. Wrap each render in this, so that the
 * caller's error path runs: the download shows its error, and the preview
 * stops waiting and shows why.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = QR_RENDER_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new QRRenderTimeoutError()), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Data bits that one QR code holds at level L, the lowest level: version 40
 * has 2,956 data codewords. qr-code-styling always reports an overflow at
 * version 40, and there the bits that the data needs do not depend on the
 * level. So the overflow message shows if a lower level can still help.
 */
const QR_MAX_DATA_BITS = 23_648;

export interface RenderErrorContext {
  hasLogo: boolean;
  /** The error correction level ("Scan Reliability" in the generator). */
  level: string;
  /** False on pages that cannot change the content, the logo, or the level. */
  editable: boolean;
}

function describeError(error: unknown) {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "";
}

/** Why a render failed, for the texts below and for other languages. */
export type RenderErrorCause =
  | "saved-content-too-long"
  | "too-long-with-logo"
  | "too-long-at-level"
  | "too-long"
  | "logo-failed"
  | "saved-logo-failed";

/**
 * The cause of a failed render, or null when it is not known.
 * qr-code-styling throws the string "code length overflow. (<needed bits> >
 * <available bits>)" from its constructor when the content does not fit in
 * one QR code at the chosen error correction level. A logo locks the level at
 * H, and the level stays at H after the logo is removed until the user changes
 * it.
 */
export function getRenderErrorCause(
  error: unknown,
  { hasLogo, level, editable }: RenderErrorContext,
): RenderErrorCause | null {
  const overflow = /code length overflow\. \((\d+)>\d+\)/.exec(
    describeError(error),
  );
  if (overflow) {
    if (!editable) return "saved-content-too-long";
    const fitsAtLowestLevel = Number(overflow[1]) <= QR_MAX_DATA_BITS;
    if (fitsAtLowestLevel && hasLogo) return "too-long-with-logo";
    if (fitsAtLowestLevel && level !== "L") return "too-long-at-level";
    return "too-long";
  }
  if (error instanceof QRRenderTimeoutError && hasLogo) {
    return editable ? "logo-failed" : "saved-logo-failed";
  }
  return null;
}

const RENDER_ERROR_MESSAGES: Record<RenderErrorCause, string> = {
  "saved-content-too-long": "This saved content is too long for one QR code.",
  "too-long-with-logo":
    "This content is too long for a QR code with a logo. Shorten it, or remove the logo and choose a lower Scan Reliability.",
  "too-long-at-level":
    "This content is too long for one QR code at this Scan Reliability. Shorten it, or choose a lower Scan Reliability.",
  "too-long": "This content is too long for one QR code. Shorten it.",
  "logo-failed": "The QR code could not be made with this logo. Choose another image.",
  "saved-logo-failed": "The saved logo of this QR code could not be drawn.",
};

/** An English message for a failed render, or null when the cause is not known. */
export function getRenderErrorMessage(error: unknown, context: RenderErrorContext) {
  const cause = getRenderErrorCause(error, context);
  return cause && RENDER_ERROR_MESSAGES[cause];
}
