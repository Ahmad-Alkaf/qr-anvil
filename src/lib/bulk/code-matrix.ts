import type QRCodeStylingClass from "qr-code-styling";
import { toQRByteString } from "@/lib/qr-styling-options";
import { MIN_LOGO_VERSION, needsLargerCode, type CodeLevel } from "./code-size";

/** The dark squares of a code, without the white border. */
export interface CodeMatrix {
  size: number;
  isDark: (row: number, column: number) => boolean;
}

/**
 * The squares come from qr-code-styling, the library of the generator, so a
 * code of a list has the same squares as a single code. Its own drawing is not
 * used: a list needs hundreds of files, and it has one SVG element for each
 * square.
 */
export async function loadMatrixMaker(): Promise<(content: string, level: CodeLevel) => CodeMatrix> {
  const { default: QRCodeStyling } = await import("qr-code-styling");
  return (content, level) => makeMatrix(QRCodeStyling, content, level);
}

function makeMatrix(
  QRCodeStyling: typeof QRCodeStylingClass,
  content: string,
  level: CodeLevel,
): CodeMatrix {
  const { _qr: code } = new QRCodeStyling({
    type: "svg",
    data: toQRByteString(content),
    qrOptions: {
      errorCorrectionLevel: level,
      // 0: the smallest version for the content.
      typeNumber: needsLargerCode(content, level) ? MIN_LOGO_VERSION : 0,
    },
  });
  if (!code) throw new Error("The QR library made no code.");
  const size = code.getModuleCount();
  const squares = Array.from({ length: size * size }, (_, index) =>
    code.isDark(Math.floor(index / size), index % size),
  );
  return { size, isDark: (row, column) => squares[row * size + column] };
}
