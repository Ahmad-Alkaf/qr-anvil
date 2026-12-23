import type { QRCornerDotType, QRCornerSquareType, QRDotType } from "./qr";
import type { ErrorCorrection } from "./qr-export";
import {
  applySmoothLogoSize,
  getLogoOptions,
  toQRByteString,
  withTimeout,
} from "./qr-styling-options";

export interface PreviewOptions {
  value: string;
  size: number;
  fgColor: string;
  bgColor: string;
  level: ErrorCorrection;
  dotType: QRDotType;
  cornerSquareType: QRCornerSquareType;
  cornerDotType: QRCornerDotType;
  logoImage: string | null;
  logoSize: number;
  logoMargin: number;
  logoOverscan: number;
}

/**
 * Draws the code of the live preview as an SVG in `frame`. People scan it from
 * the screen, so it must hold the same content as the downloaded file. It
 * rejects when the content does not fit in one QR code.
 */
export async function drawPreview(
  QRCodeStyling: typeof import("qr-code-styling").default,
  frame: HTMLElement,
  options: PreviewOptions,
): Promise<void> {
  const { size, fgColor, logoImage } = options;
  const qr = new QRCodeStyling({
    width: size,
    height: size,
    type: "svg",
    data: toQRByteString(options.value),
    margin: 4,
    dotsOptions: { color: fgColor, type: options.dotType },
    cornersSquareOptions: { color: fgColor, type: options.cornerSquareType },
    cornersDotOptions: { color: fgColor, type: options.cornerDotType },
    backgroundOptions: { color: options.bgColor },
    qrOptions: { errorCorrectionLevel: options.level },
    ...getLogoOptions(logoImage),
  });
  qr.append(frame);
  await withTimeout(qr.getRawData("svg"));

  const svg = frame.querySelector("svg");
  if (svg && logoImage) applySmoothLogoSize(svg, options);
}
